import json
from pathlib import Path

import pytest

from scripts.evaluate_damages import Place, evaluate, main, read_place, read_reference

EXAMPLE = Path(__file__).resolve().parents[1] / "eval" / "damage_reference.example.json"


@pytest.mark.parametrize(
    "location, place",
    [
        ("para-xocs posterior, cantonada dreta", Place("bumper", "rear", "right")),
        ("Paragolpes trasero, borde inferior derecho", Place("bumper", "rear", "right")),
        ("Front wheel", Place("wheel", "front", None)),
        ("Llanta davantera esquerra", Place("wheel", "front", "left")),
        ("porta del maleter, a l'esquerra del logotip", Place("trunk", "rear", "left")),
        ("Rear side panel", Place("side", "rear", None)),
    ],
)
def test_reads_part_axis_and_side_in_three_languages(location: str, place: Place) -> None:
    assert read_place(location) == place


def test_counts_found_missed_side_errors_and_extras() -> None:
    references = read_reference(EXAMPLE)
    predicted = [
        {"location": "Para-xocs davanter esquerre", "certainty": "confirmed"},
        {"location": "Llanta posterior dreta", "certainty": "possible"},  # costat equivocat
        {"location": "Capó", "certainty": "possible"},  # no és a la referència
    ]

    result = evaluate(references, predicted)

    assert result["summary"] == {
        "reference": 3,
        "predicted": 3,
        "found": 2,
        "found_confirmed": 1,
        "reference_confirmed": 2,
        "side_ok": 1,
        "side_wrong": 1,
        "side_missing": 0,
        "extra": 1,
    }
    assert [missed["id"] for missed in result["missed"]] == ["2"]


def test_accepts_the_api_response_and_rejects_unknown_parts(tmp_path: Path, capsys) -> None:
    predicted = tmp_path / "predicted.json"
    predicted.write_text(json.dumps({"mock": False, "result": [{"location": "porta posterior dreta"}]}), encoding="utf-8")
    assert main(["--reference", str(EXAMPLE), "--predicted", str(predicted)]) == 0
    assert "Trobats: 1/3" in capsys.readouterr().out

    bad = tmp_path / "bad.json"
    bad.write_text(json.dumps({"damages": [{"id": "1", "part": "spoiler"}]}), encoding="utf-8")
    with pytest.raises(ValueError, match="Invalid part"):
        read_reference(bad)
