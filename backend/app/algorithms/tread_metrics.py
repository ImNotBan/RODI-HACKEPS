from dataclasses import dataclass
from math import ceil
from statistics import mean, median
from typing import Any, Literal

ZoneName = Literal["inner", "center", "outer"]


@dataclass(frozen=True)
class TreadEvalRecord:
    sample_id: str
    tire_id: str
    zone: ZoneName
    ground_truth_mm: float
    prediction_mm: float | None
    split: Literal["calibration", "test"] = "test"
    failure_reason: str | None = None


def _percentile(values: list[float], percentile: float) -> float:
    if not values:
        raise ValueError("values cannot be empty")
    if not 0 <= percentile <= 1:
        raise ValueError("percentile must be between 0 and 1")
    ordered = sorted(values)
    index = max(0, ceil(percentile * len(ordered)) - 1)
    return ordered[index]


def _metrics_for_valid(records: list[TreadEvalRecord]) -> dict[str, float | int]:
    errors = [abs(record.prediction_mm - record.ground_truth_mm) for record in records if record.prediction_mm is not None]
    signed = [record.prediction_mm - record.ground_truth_mm for record in records if record.prediction_mm is not None]
    return {
        "samples": len(records),
        "mae_mm": round(mean(errors), 4),
        "median_absolute_error_mm": round(median(errors), 4),
        "p95_absolute_error_mm": round(_percentile(errors, 0.95), 4),
        "bias_mm": round(mean(signed), 4),
        "within_0_5_mm": round(sum(error <= 0.5 for error in errors) / len(errors), 4),
        "within_1_0_mm": round(sum(error <= 1.0 for error in errors) / len(errors), 4),
    }


def _evaluate_slice(records: list[TreadEvalRecord]) -> dict[str, Any]:
    valid = [
        record
        for record in records
        if record.prediction_mm is not None and not record.failure_reason
    ]
    failures = len(records) - len(valid)
    if not valid:
        return {
            "samples_total": len(records),
            "predictions_valid": 0,
            "failures": failures,
            "coverage": 0.0,
            "overall": None,
            "by_zone": {},
        }

    by_zone: dict[str, dict[str, float | int]] = {}
    for zone in ("inner", "center", "outer"):
        zone_records = [record for record in valid if record.zone == zone]
        if zone_records:
            by_zone[zone] = _metrics_for_valid(zone_records)

    return {
        "samples_total": len(records),
        "predictions_valid": len(valid),
        "failures": failures,
        "coverage": round(len(valid) / len(records), 4),
        "overall": _metrics_for_valid(valid),
        "by_zone": by_zone,
    }


def evaluate_tread_records(records: list[TreadEvalRecord]) -> dict[str, Any]:
    """Evaluate the held-out test split and report calibration separately."""
    if not records:
        raise ValueError("records cannot be empty")

    calibration_tires = {record.tire_id for record in records if record.split == "calibration"}
    test_tires = {record.tire_id for record in records if record.split == "test"}
    leaked_tires = calibration_tires & test_tires
    if leaked_tires:
        raise ValueError(
            "tire_id cannot appear in calibration and test: "
            + ", ".join(sorted(leaked_tires))
        )

    test_records = [record for record in records if record.split == "test"]
    if not test_records:
        raise ValueError("at least one test record is required")

    result = _evaluate_slice(test_records)
    calibration_records = [record for record in records if record.split == "calibration"]
    result["calibration"] = (
        _evaluate_slice(calibration_records) if calibration_records else None
    )
    return result
