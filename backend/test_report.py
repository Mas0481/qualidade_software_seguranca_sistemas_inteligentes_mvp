"""Relatório público e resumido da execução PyTest, sem mensagens internas."""
from datetime import datetime, timezone
from pathlib import Path
import argparse
import hashlib
import json
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
CHECKED_FILES = ["requirements.txt", "backend/app/main.py", "artifacts/model.joblib",
                 "artifacts/metadata.json", "artifacts/thresholds.json", "artifacts/protocol.json",
                 "artifacts/holdout.csv", "artifacts/nested_oof.csv", "artifacts/nested_folds.csv", "data/data.csv"]

def fingerprint(root=ROOT):
    digest = hashlib.sha256()
    for relative in CHECKED_FILES:
        digest.update(relative.encode())
        digest.update((root / relative).read_bytes())
    return digest.hexdigest()

def create_report(xml_path, root=ROOT):
    document = ET.parse(xml_path).getroot()
    cases = []
    for item in document.iter("testcase"):
        status = "passed"
        for tag in ["failure", "error", "skipped"]:
            if item.find(tag) is not None:
                status = {"failure": "failed", "error": "error", "skipped": "skipped"}[tag]
                break
        cases.append({"name": item.get("name", ""), "group": item.get("classname", ""),
                      "status": status, "duration_seconds": float(item.get("time", 0))})
    counts = {status: sum(case["status"] == status for case in cases)
              for status in ["passed", "failed", "error", "skipped"]}
    metadata = json.loads((root / "artifacts/metadata.json").read_text(encoding="utf-8"))
    thresholds = json.loads((root / "artifacts/thresholds.json").read_text(encoding="utf-8"))
    return {"executed_at": datetime.now(timezone.utc).isoformat(), "tool": "PyTest",
            "model_version": metadata["version"], "fingerprint": fingerprint(root),
            "summary": {"total": len(cases), **counts,
                        "passed_all": bool(cases) and counts["passed"] == len(cases)},
            "cases": cases, "metrics": metadata["metrics"],
            "holdout": metadata["historical_holdout"], "thresholds": thresholds}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("xml")
    parser.add_argument("destination")
    args = parser.parse_args()
    report = create_report(args.xml)
    destination = Path(args.destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Relatório: {report['summary']['passed']}/{report['summary']['total']} testes passaram.")
