from pathlib import Path

import pytest

from scripts.evaluate_tread import read_manifest

HEADER = (
    "sample_id,tire_id,zone,ground_truth_mm,prediction_mm,failure_reason,split\n"
)


def write_manifest(path: Path, row: str) -> Path:
    path.write_text(HEADER + row + "\n", encoding="utf-8")
    return path


def test_reads_valid_manifest(tmp_path: Path) -> None:
    path = write_manifest(tmp_path / "manifest.csv", "one,tire-a,inner,3.0,3.5,,test")

    records = read_manifest(path)

    assert records[0].split == "test"
    assert records[0].prediction_mm == 3.5


@pytest.mark.parametrize(
    "row, message",
    [
        ("one,tire-a,side,3.0,3.5,,test", "Invalid zone"),
        ("one,tire-a,inner,3.0,3.5,,training", "Invalid split"),
        ("one,tire-a,inner,nan,3.5,,test", "Invalid ground truth"),
    ],
)
def test_rejects_invalid_manifest(tmp_path: Path, row: str, message: str) -> None:
    path = write_manifest(tmp_path / "manifest.csv", row)

    with pytest.raises(ValueError, match=message):
        read_manifest(path)
