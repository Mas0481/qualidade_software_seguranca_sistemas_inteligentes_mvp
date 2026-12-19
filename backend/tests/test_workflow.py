from fastapi.testclient import TestClient
import json
import pytest
from backend.app.main import connection, create_app

PROFILE = {
    "enrolled": 6, "approved": 2, "grade": 12,
    "tuition_current": 0, "scholarship": 0,
    "daytime": 0, "debtor": 1, "age": 25,
    "evaluations": 10, "without_evaluations": 1, "credited": 0,
}


def test_evaluation_persists_and_follow_up_prevents_lost_updates(tmp_path):
    database = tmp_path / "test.sqlite3"
    with TestClient(create_app(database)) as client:
        result = client.post("/api/evaluations", json={**PROFILE, "reference": "ALUNO-001"})
        assert result.status_code == 201
        record = result.json()
        assert record["prediction"] in {"Dropout", "Graduate"}
        assert record["model_version"] == "3.0.0"
        update = {"status": "Em acompanhamento", "notes": "Contato realizado.", "next_contact": "2027-02-10", "version": 1}
        saved = client.patch(f"/api/evaluations/{record['id']}", json=update)
        assert saved.status_code == 200
        assert saved.json()["version"] == 2
        assert client.patch(f"/api/evaluations/{record['id']}", json=update).status_code == 409
    with TestClient(create_app(database)) as client:
        records = client.get("/api/evaluations").json()
        assert len(records) == 1
        assert records[0]["notes"] == "Contato realizado."
        assert client.delete(f"/api/evaluations/{record['id']}").status_code == 204
        assert client.get("/api/evaluations").json() == []


def test_invalid_academic_record_is_rejected(tmp_path):
    with TestClient(create_app(tmp_path / "test.sqlite3")) as client:
        response = client.post("/api/evaluations", json={**PROFILE, "reference": "A", "approved": 8})
        assert response.status_code == 422
        assert client.get("/api/evaluations").json() == []


def test_missing_expanded_fields_are_not_silently_replaced_with_zero(tmp_path):
    app = create_app(tmp_path / "test.sqlite3")
    with TestClient(app) as client:
        app.state.metadata["features"] = list(app.state.metadata["features"])
        if "evaluations" not in app.state.metadata["features"]:
            app.state.metadata["features"].append("evaluations")
        profile = {key: value for key, value in PROFILE.items() if key != "evaluations"}
        response = client.post("/api/predict", json=profile)
        assert response.status_code == 422
        assert "evaluations" in response.json()["detail"]


def test_legacy_profile_remains_readable_and_editable_with_expanded_contract(tmp_path):
    database = tmp_path / "test.sqlite3"
    app = create_app(database)
    legacy = {key: value for key, value in PROFILE.items() if key not in {"evaluations", "without_evaluations", "credited"}}
    with TestClient(app) as client:
        record = client.post("/api/evaluations", json={**PROFILE, "reference": "LEGADO-001"}).json()
        with connection(database) as storage:
            storage.execute("UPDATE evaluations SET profile = ?, model_version = ?, prediction = ? WHERE id = ?", (json.dumps(legacy), "1.0.0", "Enrolled", record["id"]))
        app.state.metadata["features"] = list(PROFILE)
        response = client.patch(f"/api/evaluations/{record['id']}", json={"status": "Em acompanhamento", "notes": "Contato confirmado.", "next_contact": None, "version": 1})
        assert response.status_code == 200
        assert response.json()["profile"] == legacy
        assert response.json()["model_version"] == "1.0.0"
        assert response.json()["prediction"] == "Enrolled"
        assert response.json()["label"] == "Permanece matriculado"


@pytest.mark.parametrize("grade_100", [0, 50, 60, 70, 80, 100])
def test_grade_scale_conversion_preserves_prediction_and_canonical_storage(tmp_path, grade_100):
    profile = {key: value for key, value in PROFILE.items() if key != "grade"}
    if grade_100 == 0:
        profile["approved"] = 0
    with TestClient(create_app(tmp_path / "test.sqlite3")) as client:
        original = client.post("/api/predict", json={**profile, "grade": grade_100 / 5})
        adapted = client.post("/api/evaluations", json={**profile, "grade_100": grade_100, "reference": "ESCALA-001"})
        assert original.status_code == 200
        assert adapted.status_code == 201
        record = adapted.json()
        assert record["prediction"] == original.json()["prediction"]
        assert record["profile"]["grade"] == pytest.approx(grade_100 / 5)
        assert "grade_100" not in record["profile"]
        assert client.get("/api/evaluations").json()[0]["profile"]["grade"] == pytest.approx(grade_100 / 5)


@pytest.mark.parametrize("grade_fields", [
    {},
    {"grade": 12, "grade_100": 60},
    {"grade_100": 101},
    {"grade_100": -1},
    {"grade_100": 49},
    {"grade_100": 49.99},
    {"grade": 21},
])
def test_invalid_or_ambiguous_grade_scales_are_rejected(tmp_path, grade_fields):
    profile = {key: value for key, value in PROFILE.items() if key != "grade"}
    with TestClient(create_app(tmp_path / "test.sqlite3")) as client:
        response = client.post("/api/evaluations", json={**profile, **grade_fields, "reference": "INVALIDO"})
        assert response.status_code == 422
        assert client.get("/api/evaluations").json() == []


def test_frontend_examples_respect_original_grade_equivalence(tmp_path):
    with TestClient(create_app(tmp_path / "test.sqlite3")) as client:
        examples = client.get("/api/examples").json()
        assert {example["target"] for example in examples} == {"Dropout", "Graduate"}
        for example in examples:
            profile = {key: value for key, value in example.items() if key != "target"}
            grade = profile.pop("grade") * 5
            if profile["approved"] > 0:
                assert 50 <= grade <= 100
            else:
                assert grade == 0
            assert client.post("/api/predict", json={**profile, "grade_100": grade}).status_code == 200
