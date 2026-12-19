"""Barreira de desempenho do pipeline binário realmente servido pela API."""
import hashlib
import json
from pathlib import Path

import joblib
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sklearn.dummy import DummyClassifier
from sklearn.metrics import f1_score, precision_score, recall_score
from backend.app import main

ROOT = Path(__file__).resolve().parents[2]
ARTIFACTS = ROOT / "artifacts"
STUDY = ROOT / "experiments" / "binary"
MINIMUMS = {"f1_macro_min": 0.80, "dropout_recall_min": 0.80, "dropout_precision_min": 0.75}
CLASSES = {"Dropout", "Graduate"}


def read_json(name, folder=ARTIFACTS):
    return json.loads((folder / name).read_text(encoding="utf-8"))


def verify_performance(y, predicted, recorded):
    measured = {
        "f1_macro": f1_score(y, predicted, average="macro"),
        "dropout_recall": recall_score(y, predicted, pos_label="Dropout"),
        "dropout_precision": precision_score(y, predicted, pos_label="Dropout"),
    }
    for metric, value in measured.items():
        assert value >= MINIMUMS[f"{metric}_min"], f"{metric} abaixo do mínimo: {value:.3f}"
        assert value == pytest.approx(recorded[metric])


def test_exported_binary_pipeline_meets_fixed_requirements():
    metadata = read_json("metadata.json")
    thresholds = read_json("thresholds.json")
    assert metadata["version"] == "3.0.0"
    assert metadata["task"] == "binary_dropout_vs_graduation"
    assert metadata["approved"] is True
    assert {key: thresholds[key] for key in MINIMUMS} == MINIMUMS
    model_path = ARTIFACTS / "model.joblib"
    assert hashlib.sha256(model_path.read_bytes()).hexdigest() == metadata["model_sha256"]
    model = joblib.load(model_path)
    assert set(model.classes_) == CLASSES
    assert list(model.feature_names_in_) == metadata["features"]
    evaluation = pd.read_csv(ARTIFACTS / "holdout.csv")
    development = pd.read_csv(ARTIFACTS / "nested_oof.csv")
    predicted = model.predict(evaluation[metadata["features"]])
    assert set(predicted) <= CLASSES
    verify_performance(evaluation["target"], predicted, metadata["historical_holdout"])
    baseline = DummyClassifier(strategy="most_frequent").fit(development[metadata["features"]], development["target"])
    baseline_score = f1_score(evaluation["target"], baseline.predict(evaluation[metadata["features"]]), average="macro")
    assert f1_score(evaluation["target"], predicted, average="macro") > baseline_score


def test_enrolled_is_excluded_and_external_predictions_are_traceable():
    metadata = read_json("metadata.json")
    protocol = read_json("protocol.json")
    original = pd.read_csv(ROOT / "data" / "data.csv", sep=";")
    development = pd.read_csv(ARTIFACTS / "nested_oof.csv")
    holdout = pd.read_csv(ARTIFACTS / "holdout.csv")
    assert metadata["excluded_rows"] == 794
    assert metadata["class_counts"] == {"Dropout": 1421, "Graduate": 2209}
    assert len(development) == 2904
    assert len(holdout) == 726
    assert development["source_row"].is_unique and holdout["source_row"].is_unique
    assert set(development["source_row"]).isdisjoint(holdout["source_row"])
    for frame in [development, holdout]:
        assert set(frame["target"]) == CLASSES
        assert original.loc[frame["source_row"], "Target"].tolist() == frame["target"].tolist()
    assert set(development["outer_fold"]) == {1, 2, 3, 4, 5}
    assert protocol["outer_folds"] == 5 and protocol["inner_folds"] == 3
    assert hashlib.sha256((ARTIFACTS / "protocol.json").read_bytes()).hexdigest() == metadata["protocol_sha256"]
    verify_performance(development["target"], development["prediction"], metadata["metrics"])


def test_four_algorithms_and_feature_variants_are_compared():
    metadata = read_json("metadata.json")
    folds = pd.read_csv(ARTIFACTS / "nested_folds.csv")
    comparison = pd.read_csv(ARTIFACTS / "comparison.csv")
    for feature_set in ["basic", "expanded"]:
        subset = folds[folds.feature_set == feature_set]
        assert set(subset.algorithm) == {"KNN", "Arvore", "NaiveBayes", "SVM"}
        assert subset.groupby("algorithm").size().eq(5).all()
    assert comparison["f1_macro_std"].ge(0).all()
    assert metadata["evaluation_status"] == "reused_public_data_requires_external_validation"
    assert read_json("evaluation.json", STUDY)["approved"] is True


def test_backend_refuses_model_with_insufficient_dropout_precision(tmp_path, monkeypatch):
    artifacts = tmp_path / "artifacts"
    artifacts.mkdir()
    metadata = read_json("metadata.json")
    metadata["metrics"]["dropout_precision"] = 0.74
    (artifacts / "metadata.json").write_text(json.dumps(metadata), encoding="utf-8")
    (artifacts / "thresholds.json").write_text(json.dumps(read_json("thresholds.json")), encoding="utf-8")
    monkeypatch.setattr(main, "ARTIFACTS", artifacts)
    with pytest.raises(RuntimeError, match="reprovado"):
        with TestClient(main.create_app(tmp_path / "test.sqlite3")):
            pass
