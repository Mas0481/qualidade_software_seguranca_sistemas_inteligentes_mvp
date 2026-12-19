"""Experimento binário de evasão e conclusão, reproduzido no notebook."""
from pathlib import Path
import hashlib
import io
import json
import platform
import urllib.request
import zipfile

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.metrics import ConfusionMatrixDisplay, classification_report, f1_score, make_scorer, precision_score, recall_score
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import MinMaxScaler, OneHotEncoder, StandardScaler
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier

SEED = 42
SOURCE_URL = "https://archive.ics.uci.edu/static/public/697/predict+students+dropout+and+academic+success.zip"
SOURCE_SHA256 = "3ef126de5cefff26eb11fbb4237f1a1401cb64b488e2f1d598c23cedeb4c45ae"
FEATURES = {
    "Curricular units 1st sem (enrolled)": "enrolled",
    "Curricular units 1st sem (approved)": "approved",
    "Curricular units 1st sem (grade)": "grade",
    "Tuition fees up to date": "tuition_current",
    "Scholarship holder": "scholarship",
    "Daytime/evening attendance": "daytime",
    "Debtor": "debtor",
    "Age at enrollment": "age",
    "Curricular units 1st sem (evaluations)": "evaluations",
    "Curricular units 1st sem (without evaluations)": "without_evaluations",
    "Curricular units 1st sem (credited)": "credited",
}
FEATURE_SETS = {"basic": list(FEATURES.values())[:8], "expanded": list(FEATURES.values())}
CATEGORICAL = ["tuition_current", "scholarship", "daytime", "debtor"]
CLASSES = ["Dropout", "Graduate"]
# Política fixada antes dos experimentos binários, independente dos resultados obtidos.
POLICY = {
    "version": "3.0.0", "seed": SEED,
    "f1_macro_min": 0.80, "dropout_recall_min": 0.80, "dropout_precision_min": 0.75,
    "expanded_min_gain": 0.01, "outer_folds": 5, "inner_folds": 3,
    "holdout_fraction": 0.20,
    "evaluation_status": "reused_public_data_requires_external_validation",
    "rationale": "Binario: F1 macro >= 0.80, recall de evasao >= 0.80 e precisao de evasao >= 0.75, tanto na CV aninhada quanto no holdout binario de desenvolvimento. Excluir Enrolled. Selecao interna e comparacao de oito e onze campos. Politica fixada antes dos resultados.",
}


def load_dataset(local_csv=None):
    if local_csv:
        raw = Path(local_csv).read_bytes()
    else:
        with urllib.request.urlopen(SOURCE_URL, timeout=90) as response:
            archive = zipfile.ZipFile(io.BytesIO(response.read()))
        raw = archive.read(next(name for name in archive.namelist() if name.endswith("data.csv")))
    digest = hashlib.sha256(raw).hexdigest()
    if digest != SOURCE_SHA256:
        raise ValueError("A fonte mudou. Revise o protocolo antes de usar uma nova versão.")
    data = pd.read_csv(io.BytesIO(raw), sep=";")
    data.columns = data.columns.str.strip()
    if data[list(FEATURES) + ["Target"]].isna().any().any():
        raise ValueError("Valores ausentes inesperados na base.")
    return data, digest


def metric_values(y, predictions):
    report = classification_report(y, predictions, labels=CLASSES, output_dict=True, zero_division=0)
    return {
        "f1_macro": f1_score(y, predictions, labels=CLASSES, average="macro", zero_division=0),
        "dropout_recall": report["Dropout"]["recall"],
        "dropout_precision": report["Dropout"]["precision"], "report": report,
    }


def meets_policy(metrics):
    return (metrics["f1_macro"] >= POLICY["f1_macro_min"]
            and metrics["dropout_recall"] >= POLICY["dropout_recall_min"]
            and metrics["dropout_precision"] >= POLICY["dropout_precision_min"])


def selection_score(metrics):
    return (metrics["f1_macro"]
            - max(0, POLICY["dropout_recall_min"] - metrics["dropout_recall"])
            - max(0, POLICY["dropout_precision_min"] - metrics["dropout_precision"]))


def choose_index(results):
    values = [{key: float(results[f"mean_test_{key}"][i]) for key in ["f1_macro", "dropout_recall", "dropout_precision"]}
              for i in range(len(results["params"]))]
    return max(range(len(values)), key=lambda i: (meets_policy(values[i]), selection_score(values[i])))


def make_pipeline(classifier, columns):
    numeric = [column for column in columns if column not in CATEGORICAL]
    preprocessing = ColumnTransformer([
        ("numeric", StandardScaler(), numeric),
        ("categorical", OneHotEncoder(handle_unknown="error", sparse_output=False), CATEGORICAL),
    ])
    return Pipeline([("preprocessing", preprocessing), ("classifier", classifier)])


def search_spaces():
    scaling = {"preprocessing__numeric": [StandardScaler(), MinMaxScaler()]}
    weights = [None, "balanced", {"Dropout": 1.5, "Graduate": 1}]
    return {
        "KNN": (KNeighborsClassifier(), {**scaling, "classifier__n_neighbors": [7, 21], "classifier__weights": ["uniform", "distance"]}),
        "Arvore": (DecisionTreeClassifier(random_state=SEED), {
            "classifier__max_depth": [4, 8], "classifier__min_samples_leaf": [10, 25], "classifier__class_weight": weights,
        }),
        "NaiveBayes": (GaussianNB(), {**scaling, "classifier__var_smoothing": [1e-9, 1e-2]}),
        "SVM": (SVC(), {**scaling, "classifier__C": [2, 8], "classifier__class_weight": weights}),
    }


def search_candidates(X, y, seed):
    scoring = {
        "f1_macro": "f1_macro",
        "dropout_recall": make_scorer(recall_score, labels=["Dropout"], average="macro", zero_division=0),
        "dropout_precision": make_scorer(precision_score, labels=["Dropout"], average="macro", zero_division=0),
    }
    candidates = []
    for feature_set, columns in FEATURE_SETS.items():
        for algorithm, (estimator, parameters) in search_spaces().items():
            search = GridSearchCV(
                make_pipeline(estimator, columns), parameters, scoring=scoring,
                cv=StratifiedKFold(n_splits=POLICY["inner_folds"], shuffle=True, random_state=seed),
                n_jobs=1, refit=choose_index, error_score="raise",
            )
            search.fit(X[columns], y)
            metrics = {key: float(search.cv_results_[f"mean_test_{key}"][search.best_index_]) for key in scoring}
            candidates.append({"feature_set": feature_set, "algorithm": algorithm,
                               "columns": columns, "metrics": metrics,
                               "parameters": str(search.best_params_), "model": search.best_estimator_})
    return candidates


def choose_candidate(candidates):
    def best_for(feature_set):
        subset = [candidate for candidate in candidates if candidate["feature_set"] == feature_set]
        return max(subset, key=lambda candidate: (meets_policy(candidate["metrics"]), selection_score(candidate["metrics"])))
    basic = best_for("basic")
    expanded = best_for("expanded")
    if meets_policy(expanded["metrics"]) and not meets_policy(basic["metrics"]):
        return expanded
    if meets_policy(basic["metrics"]) and not meets_policy(expanded["metrics"]):
        return basic
    if selection_score(expanded["metrics"]) >= selection_score(basic["metrics"]) + POLICY["expanded_min_gain"]:
        return expanded
    return basic


def evaluate_nested(X, y, output):
    fold_results = []
    predictions = np.empty(len(y), dtype=object)
    baseline_predictions = np.empty(len(y), dtype=object)
    fold_numbers = np.zeros(len(y), dtype=int)
    candidate_predictions = {f"{feature_set}/{algorithm}": np.empty(len(y), dtype=object)
                             for feature_set in FEATURE_SETS for algorithm in search_spaces()}
    outer = StratifiedKFold(n_splits=POLICY["outer_folds"], shuffle=True, random_state=SEED + 1)
    for fold, (train_positions, test_positions) in enumerate(outer.split(X, y), 1):
        candidates = search_candidates(X.iloc[train_positions], y.iloc[train_positions], SEED + fold)
        selected = choose_candidate(candidates)
        for candidate in candidates:
            predicted = candidate["model"].predict(X.iloc[test_positions][candidate["columns"]])
            key = f"{candidate['feature_set']}/{candidate['algorithm']}"
            candidate_predictions[key][test_positions] = predicted
            measured = metric_values(y.iloc[test_positions], predicted)
            fold_results.append({
                "fold": fold, "feature_set": candidate["feature_set"], "algorithm": candidate["algorithm"],
                **{metric: measured[metric] for metric in ["f1_macro", "dropout_recall", "dropout_precision"]},
                "parameters": candidate["parameters"],
            })
        predictions[test_positions] = selected["model"].predict(X.iloc[test_positions][selected["columns"]])
        baseline = DummyClassifier(strategy="most_frequent").fit(X.iloc[train_positions], y.iloc[train_positions])
        baseline_predictions[test_positions] = baseline.predict(X.iloc[test_positions])
        fold_numbers[test_positions] = fold
        measured = metric_values(y.iloc[test_positions], predictions[test_positions])
        fold_results.append({"fold": fold, "feature_set": "selection", "algorithm": "selection", **{key: measured[key] for key in ["f1_macro", "dropout_recall", "dropout_precision"]}, "parameters": f"{selected['feature_set']}/{selected['algorithm']}"})
        pd.DataFrame(fold_results).to_csv(output / "nested_folds.csv", index=False)
        print(f"Fold externo {fold}/5: {selected['feature_set']}/{selected['algorithm']} F1={measured['f1_macro']:.3f}", flush=True)
    folds = pd.DataFrame(fold_results)
    summary = folds.groupby(["feature_set", "algorithm"])[["f1_macro", "dropout_recall", "dropout_precision"]].agg(["mean", "std"])
    summary.columns = ["_".join(column) for column in summary.columns]
    summary.reset_index().to_csv(output / "comparison.csv", index=False)
    oof = X.copy()
    oof["target"] = y
    oof["outer_fold"] = fold_numbers
    oof["prediction"] = predictions
    oof["baseline_prediction"] = baseline_predictions
    oof["source_row"] = X.index
    for key, values in candidate_predictions.items():
        oof[key] = values
    oof.to_csv(output / "nested_oof.csv", index=False)
    metrics = metric_values(y, predictions)
    metrics["baseline_f1_macro"] = metric_values(y, baseline_predictions)["f1_macro"]
    return metrics, summary.reset_index(), folds


def train(output_dir="experiments/binary", local_csv=None):
    output = Path(output_dir)
    output.mkdir(parents=True, exist_ok=True)
    # Os limites e espaços de busca são gravados antes de acessar resultados.
    protocol = {**POLICY, "feature_sets": FEATURE_SETS,
                "search_spaces": {key: str(parameters) for key, (_, parameters) in search_spaces().items()}}
    protocol_json = json.dumps(protocol, indent=2, sort_keys=True)
    (output / "protocol.json").write_text(protocol_json, encoding="utf-8")
    (output / "thresholds.json").write_text(json.dumps(POLICY, indent=2), encoding="utf-8")
    data, digest = load_dataset(local_csv)
    excluded_rows = int((data["Target"] == "Enrolled").sum())
    data = data[data["Target"].isin(CLASSES)].copy()
    print("Base binária:", data["Target"].value_counts().to_dict(), "Excluídos:", excluded_rows, flush=True)
    X = data[list(FEATURES)].rename(columns=FEATURES)
    y = data["Target"]
    X_development, X_historical, y_development, y_historical = train_test_split(
        X, y, test_size=POLICY["holdout_fraction"], random_state=SEED, stratify=y,
    )
    nested_metrics, comparison, folds = evaluate_nested(X_development, y_development, output)
    # A decisão final repete a seleção interna no desenvolvimento inteiro.
    final_candidates = search_candidates(X_development, y_development, SEED)
    selected = choose_candidate(final_candidates)
    internal_results = [{key: value for key, value in candidate.items() if key != "model"} for candidate in final_candidates]
    (output / "internal_selection.json").write_text(json.dumps(internal_results, indent=2), encoding="utf-8")
    model = selected["model"]
    columns = selected["columns"]
    historical_predictions = model.predict(X_historical[columns])
    historical_metrics = metric_values(y_historical, historical_predictions)
    baseline = DummyClassifier(strategy="most_frequent").fit(X_development, y_development)
    historical_metrics["baseline_f1_macro"] = metric_values(y_historical, baseline.predict(X_historical))["f1_macro"]
    approved = (meets_policy(nested_metrics) and meets_policy(historical_metrics)
                and nested_metrics["f1_macro"] > nested_metrics["baseline_f1_macro"]
                and historical_metrics["f1_macro"] > historical_metrics["baseline_f1_macro"])
    report = {
        "version": "3.0.0", "task": "binary_dropout_vs_graduation", "class_counts": y.value_counts().to_dict(), "excluded_rows": excluded_rows, "approved": approved, "algorithm": selected["algorithm"],
        "feature_set": selected["feature_set"], "features": columns, "classes": CLASSES,
        "parameters": selected["parameters"], "metrics": nested_metrics,
        "historical_holdout": historical_metrics,
        "nested_cv": {"outer_folds": POLICY["outer_folds"], "inner_folds": POLICY["inner_folds"],
                      "fold_metrics": folds[folds.algorithm == "selection"].to_dict(orient="records")},
        "cv_results": comparison.to_dict(orient="records"),
        "train_rows": len(X_development), "test_rows": len(X_historical),
        "sklearn_version": sklearn.__version__, "python_version": platform.python_version(),
        "source_url": SOURCE_URL, "source_sha256": digest,
        "protocol_sha256": hashlib.sha256((output / "protocol.json").read_bytes()).hexdigest(),
        "seed": SEED, "evaluation_status": POLICY["evaluation_status"],
        "scope": "Evasao versus conclusao entre trajetorias com desfecho conhecido. Enrolled excluido. Indicadores do primeiro semestre, notas de 0 a 20. Dados publicos reutilizados; uso prospectivo com estudantes ativos ainda requer validacao externa.",
    }
    # Um resultado reprovado salva o diagnóstico e não exporta o modelo.
    (output / "evaluation.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    X_historical[columns].assign(target=y_historical, source_row=X_historical.index).to_csv(output / "holdout.csv", index=False)
    oof = pd.read_csv(output / "nested_oof.csv")
    ConfusionMatrixDisplay.from_predictions(oof["target"], oof["prediction"], labels=CLASSES, cmap="Blues")
    plt.title("Predições externas — validação cruzada aninhada")
    plt.tight_layout()
    plt.savefig(output / "confusion_matrix.png", dpi=150)
    plt.close()
    print("Resultado:", selected["feature_set"], selected["algorithm"], "aprovado:", approved, flush=True)
    print("CV aninhada:", {key: value for key, value in nested_metrics.items() if key != "report"})
    print("Holdout binário de desenvolvimento:", {key: value for key, value in historical_metrics.items() if key != "report"})
    if approved:
        joblib.dump(model, output / "model.joblib")
        report["model_sha256"] = hashlib.sha256((output / "model.joblib").read_bytes()).hexdigest()
        (output / "metadata.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        examples = X_development.assign(target=y_development).groupby("target").head(1)
        examples[columns + ["target"]].to_json(output / "examples.json", orient="records", indent=2)
    return report


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--local-csv")
    parser.add_argument("--output", default="experiments/binary")
    arguments = parser.parse_args()
    train(arguments.output, arguments.local_csv)
