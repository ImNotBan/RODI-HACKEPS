import argparse
import csv
import json
from math import isfinite
from pathlib import Path

from app.algorithms.tread_metrics import TreadEvalRecord, evaluate_tread_records


def _optional_float(value: str) -> float | None:
    value = value.strip()
    return float(value) if value else None


REQUIRED_COLUMNS = {
    "sample_id",
    "tire_id",
    "zone",
    "ground_truth_mm",
    "prediction_mm",
    "failure_reason",
    "split",
}


def read_manifest(path: Path) -> list[TreadEvalRecord]:
    records: list[TreadEvalRecord] = []
    with path.open(encoding="utf-8", newline="") as source:
        reader = csv.DictReader(source)
        missing = REQUIRED_COLUMNS - set(reader.fieldnames or ())
        if missing:
            raise ValueError(f"Missing manifest columns: {', '.join(sorted(missing))}")

        for line_number, row in enumerate(reader, start=2):
            zone = row["zone"].strip()
            split = row["split"].strip()
            if zone not in {"inner", "center", "outer"}:
                raise ValueError(f"Invalid zone on line {line_number}: {zone}")
            if split not in {"calibration", "test"}:
                raise ValueError(f"Invalid split on line {line_number}: {split}")

            ground_truth = float(row["ground_truth_mm"])
            prediction = _optional_float(row["prediction_mm"])
            if not isfinite(ground_truth) or ground_truth < 0:
                raise ValueError(f"Invalid ground truth on line {line_number}")
            if prediction is not None and (not isfinite(prediction) or prediction < 0):
                raise ValueError(f"Invalid prediction on line {line_number}")

            records.append(
                TreadEvalRecord(
                    sample_id=row["sample_id"],
                    tire_id=row["tire_id"],
                    zone=zone,
                    ground_truth_mm=ground_truth,
                    prediction_mm=prediction,
                    split=split,
                    failure_reason=row["failure_reason"].strip() or None,
                )
            )
    return records


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate tread-depth predictions against gauge measurements.")
    parser.add_argument("--manifest", type=Path, required=True)
    args = parser.parse_args()

    metrics = evaluate_tread_records(read_manifest(args.manifest))
    print(json.dumps(metrics, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
