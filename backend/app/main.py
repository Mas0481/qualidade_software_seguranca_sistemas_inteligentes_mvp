"""API local de avaliação e acompanhamento acadêmico."""
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal
import hashlib
import json
import os
import sqlite3

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from backend.test_report import fingerprint
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ROOT = Path(__file__).resolve().parents[2]
ARTIFACTS = ROOT / "artifacts"
LABELS = {"Dropout": "Evasão", "Enrolled": "Permanece matriculado", "Graduate": "Conclusão"}


class Profile(BaseModel):
    """Informe exatamente uma média, grade (0–20) ou grade_100 (0–100)."""
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    enrolled: int = Field(ge=0, le=40, strict=True)
    approved: int = Field(ge=0, le=40, strict=True)
    grade: float | None = Field(default=None, ge=0, le=20, description="Média na escala original 0–20. Alternativa a grade_100.")
    grade_100: float | None = Field(default=None, ge=0, le=100, description="Média de 50 a 100, inclusive, com unidades aprovadas; zero sem aprovações. Equivalente a 10–20 na base portuguesa. Alternativa a grade.")
    tuition_current: Literal[0, 1]
    scholarship: Literal[0, 1]
    daytime: Literal[0, 1]
    debtor: Literal[0, 1]
    age: int = Field(ge=16, le=100, strict=True)
    evaluations: int | None = Field(default=None, ge=0, le=100, strict=True)
    without_evaluations: int | None = Field(default=None, ge=0, le=40, strict=True)
    credited: int | None = Field(default=None, ge=0, le=40, strict=True)

    @model_validator(mode="after")
    def validate_academic_record(self):
        if (self.grade is None) == (self.grade_100 is None):
            raise ValueError("Informe exatamente uma média: grade (0–20) ou grade_100 (0–100).")
        normalized_grade = self.model_values()["grade"]
        if self.approved > self.enrolled:
            raise ValueError("Aprovações não podem superar as unidades matriculadas.")
        if self.approved == 0 and normalized_grade != 0:
            raise ValueError("Sem aprovações, a média das unidades aprovadas deve ser zero.")
        if self.approved > 0 and normalized_grade < 10:
            raise ValueError("Com unidades aprovadas, informe média de 50 a 100 na interface, equivalente a 10 a 20 na escala portuguesa.")
        if self.without_evaluations is not None and self.without_evaluations > self.enrolled:
            raise ValueError("Unidades sem avaliação não podem superar as unidades matriculadas.")
        return self

    def model_values(self):
        """Retorna os indicadores na escala canônica usada pelo modelo e banco."""
        values = self.model_dump(include=set(Profile.model_fields), exclude_none=True)
        grade_100 = values.pop("grade_100", None)
        if grade_100 is not None:
            values["grade"] = grade_100 / 5
        return values


class EvaluationInput(Profile):
    reference: str = Field(min_length=1, max_length=80)

    @field_validator("reference")
    @classmethod
    def clean_reference(cls, value):
        value = value.strip()
        if not value or any(ord(character) < 32 for character in value):
            raise ValueError("Informe uma identificação interna válida.")
        return value


class FollowUpInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["Pendente", "Em acompanhamento", "Concluído"]
    notes: str = Field(max_length=3000)
    next_contact: str | None = None
    version: int = Field(ge=1, strict=True)

    @field_validator("next_contact")
    @classmethod
    def validate_date(cls, value):
        if value is not None:
            from datetime import date
            date.fromisoformat(value)
        return value


@contextmanager
def connection(db_path):
    database = sqlite3.connect(db_path, timeout=15)
    database.row_factory = sqlite3.Row
    try:
        yield database
        database.commit()
    except Exception:
        database.rollback()
        raise
    finally:
        database.close()


def now():
    return datetime.now(timezone.utc).isoformat()


def serialize(row):
    record = dict(row)
    record["profile"] = json.loads(record["profile"])
    record["label"] = LABELS[record["prediction"]]
    return record


def create_app(db_path=None):
    storage = Path(db_path or Path(os.getenv("ALUNO_DATA_DIR", ROOT / "runtime")) / "alunos.sqlite3")

    @asynccontextmanager
    async def lifespan(app):
        metadata = json.loads((ARTIFACTS / "metadata.json").read_text(encoding="utf-8"))
        thresholds = json.loads((ARTIFACTS / "thresholds.json").read_text(encoding="utf-8"))
        evaluations = [metadata["metrics"]]
        if "historical_holdout" in metadata:
            evaluations.append(metadata["historical_holdout"])
        for evaluation in evaluations:
            if (evaluation["f1_macro"] < thresholds["f1_macro_min"]
                    or evaluation["dropout_recall"] < thresholds["dropout_recall_min"]
                    or ("enrolled_f1_min" in thresholds
                        and evaluation.get("enrolled_f1", 0) < thresholds["enrolled_f1_min"])
                    or ("dropout_precision_min" in thresholds
                        and evaluation.get("dropout_precision", 0) < thresholds["dropout_precision_min"])):
                raise RuntimeError("O artefato foi reprovado nos requisitos de desempenho.")
        model_path = ARTIFACTS / "model.joblib"
        if hashlib.sha256(model_path.read_bytes()).hexdigest() != metadata["model_sha256"]:
            raise RuntimeError("O modelo não corresponde ao artefato verificado.")
        # Joblib executa desserialização Python. Somente o arquivo local da entrega é aceito.
        app.state.model = joblib.load(model_path)
        if set(app.state.model.classes_) != set(metadata["classes"]):
            raise RuntimeError("As classes do modelo diferem do contrato publicado.")
        app.state.metadata = metadata
        app.state.requirements = thresholds
        storage.parent.mkdir(parents=True, exist_ok=True)
        with connection(storage) as database:
            database.execute("""
                CREATE TABLE IF NOT EXISTS evaluations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    reference TEXT NOT NULL,
                    profile TEXT NOT NULL,
                    prediction TEXT NOT NULL,
                    model_version TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'Pendente',
                    notes TEXT NOT NULL DEFAULT '',
                    next_contact TEXT,
                    version INTEGER NOT NULL DEFAULT 1
                )
            """)
        yield

    app = FastAPI(title="Aluno em Foco", version="3.3.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5174", "http://127.0.0.1:5174"],
        allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Content-Type"],
    )

    def predict(profile, request):
        values = profile.model_values()
        features = request.app.state.metadata["features"]
        missing = [feature for feature in features if feature not in values]
        if missing:
            raise HTTPException(422, "Preencha os indicadores exigidos pelo modelo atual: " + ", ".join(missing))
        frame = pd.DataFrame([values], columns=features)
        return str(request.app.state.model.predict(frame)[0])

    @app.get("/api/tests", tags=["Documentação"])
    def test_results():
        """Consulta evidência de execução; não executa comandos ou testes."""
        report_path = ROOT / "reports" / "test-report.json"
        if not report_path.is_file():
            return JSONResponse({"available": False}, headers={"Cache-Control": "no-store"})
        try:
            report = json.loads(report_path.read_text(encoding="utf-8"))
            report["available"] = True
            report["matches_current_artifacts"] = report.get("fingerprint") == fingerprint(ROOT)
            return JSONResponse(report, headers={"Cache-Control": "no-store"})
        except (ValueError, OSError):
            raise HTTPException(503, "Não foi possível ler ou verificar o relatório de testes.")

    @app.get("/api/notebook", response_class=FileResponse, tags=["Documentação"])
    def download_notebook():
        """Disponibiliza o notebook de pesquisa que acompanha esta versão."""
        notebook = ROOT / "notebooks" / "aluno_em_foco_final.ipynb"
        if not notebook.is_file():
            raise HTTPException(404, "Notebook não disponível nesta instalação.")
        return FileResponse(notebook, media_type="application/x-ipynb+json", filename="aluno_em_foco_final.ipynb")

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    @app.get("/api/model")
    def model_info(request: Request):
        metadata = request.app.state.metadata
        keys = ["version", "algorithm", "features", "metrics", "scope", "train_rows", "test_rows",
                "historical_holdout", "nested_cv", "evaluation_status", "feature_set", "task", "classes", "class_counts", "excluded_rows"]
        result = {key: metadata[key] for key in keys if key in metadata}
        result["requirements"] = request.app.state.requirements
        study_path = ROOT / "experiments" / "v2" / "evaluation.json"
        if study_path.is_file() and "nested_cv" not in metadata:
            study = json.loads(study_path.read_text(encoding="utf-8"))
            result["evaluation_v2"] = {key: study[key] for key in ["approved", "algorithm", "feature_set", "metrics", "historical_holdout", "nested_cv"]}
        return result

    @app.get("/api/examples")
    def examples(request: Request):
        data = pd.read_csv(ARTIFACTS / "holdout.csv")
        compatible = ((data["approved"] > 0) & (data["grade"] >= 10)) | ((data["approved"] == 0) & (data["grade"] == 0))
        samples = data[compatible].groupby("target", sort=False).head(1)
        return samples[request.app.state.metadata["features"] + ["target"]].to_dict(orient="records")

    @app.post("/api/predict")
    def preview(profile: Profile, request: Request):
        prediction = predict(profile, request)
        return {"prediction": prediction, "label": LABELS[prediction]}

    @app.post("/api/evaluations", status_code=201)
    def evaluate(payload: EvaluationInput, request: Request):
        prediction = predict(payload, request)
        timestamp = now()
        with connection(storage) as database:
            cursor = database.execute(
                """INSERT INTO evaluations
                   (reference, profile, prediction, model_version, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (payload.reference, json.dumps(payload.model_values()),
                 prediction, request.app.state.metadata["version"], timestamp, timestamp),
            )
            row = database.execute("SELECT * FROM evaluations WHERE id = ?", (cursor.lastrowid,)).fetchone()
        return serialize(row)

    @app.get("/api/evaluations")
    def list_evaluations():
        with connection(storage) as database:
            rows = database.execute("SELECT * FROM evaluations ORDER BY created_at DESC, id DESC").fetchall()
        return [serialize(row) for row in rows]

    @app.patch("/api/evaluations/{evaluation_id}")
    def follow_up(evaluation_id: int, payload: FollowUpInput):
        with connection(storage) as database:
            cursor = database.execute(
                """UPDATE evaluations SET status = ?, notes = ?, next_contact = ?,
                   updated_at = ?, version = version + 1 WHERE id = ? AND version = ?""",
                (payload.status, payload.notes, payload.next_contact, now(), evaluation_id, payload.version),
            )
            if cursor.rowcount == 0:
                exists = database.execute("SELECT id FROM evaluations WHERE id = ?", (evaluation_id,)).fetchone()
                if exists:
                    raise HTTPException(409, "O registro foi atualizado. Recarregue antes de salvar.")
                raise HTTPException(404, "Avaliação não encontrada.")
            row = database.execute("SELECT * FROM evaluations WHERE id = ?", (evaluation_id,)).fetchone()
        return serialize(row)

    @app.delete("/api/evaluations/{evaluation_id}", status_code=204)
    def delete_evaluation(evaluation_id: int):
        with connection(storage) as database:
            cursor = database.execute("DELETE FROM evaluations WHERE id = ?", (evaluation_id,))
            if cursor.rowcount == 0:
                raise HTTPException(404, "Avaliação não encontrada.")

    @app.get("/api/{path:path}", include_in_schema=False)
    def unknown_api(path: str):
        raise HTTPException(404, "Endpoint não encontrado.")

    frontend = ROOT / "frontend" / "dist"
    if frontend.is_dir():
        app.mount("/", StaticFiles(directory=frontend, html=True), name="frontend")
    return app


app = create_app()
