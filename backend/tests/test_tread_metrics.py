import pytest

from app.algorithms.tread_metrics import TreadEvalRecord, evaluate_tread_records


def test_evaluation_metrics_match_known_example() -> None:
    records = [
        TreadEvalRecord("one", "a", "inner", 2.0, 2.5),
        TreadEvalRecord("two", "b", "center", 4.0, 3.0),
        TreadEvalRecord("three", "c", "outer", 6.0, 6.0),
    ]

    metrics = evaluate_tread_records(records)

    assert metrics["overall"]["mae_mm"] == 0.5
    assert metrics["overall"]["median_absolute_error_mm"] == 0.5
    assert metrics["overall"]["p95_absolute_error_mm"] == 1.0
    assert metrics["overall"]["bias_mm"] == -0.1667
    assert metrics["overall"]["within_0_5_mm"] == 0.6667
    assert metrics["overall"]["within_1_0_mm"] == 1.0
    assert metrics["coverage"] == 1.0


def test_failures_are_counted_and_excluded_from_mae() -> None:
    records = [
        TreadEvalRecord("valid", "a", "inner", 2.0, 2.2),
        TreadEvalRecord(
            "failed",
            "b",
            "center",
            4.0,
            None,
            failure_reason="probe_not_detected",
        ),
    ]

    metrics = evaluate_tread_records(records)

    assert metrics["failures"] == 1
    assert metrics["coverage"] == 0.5
    assert metrics["overall"]["mae_mm"] == 0.2


def test_official_metrics_use_only_test_split() -> None:
    records = [
        TreadEvalRecord("cal", "a", "inner", 2.0, 8.0, "calibration"),
        TreadEvalRecord("test", "b", "inner", 2.0, 2.5, "test"),
    ]

    metrics = evaluate_tread_records(records)

    assert metrics["overall"]["mae_mm"] == 0.5
    assert metrics["calibration"]["overall"]["mae_mm"] == 6.0


def test_rejects_tire_leakage_between_splits() -> None:
    records = [
        TreadEvalRecord("cal", "same-tire", "inner", 2.0, 2.0, "calibration"),
        TreadEvalRecord("test", "same-tire", "outer", 2.0, 2.0, "test"),
    ]

    with pytest.raises(ValueError, match="same-tire"):
        evaluate_tread_records(records)
