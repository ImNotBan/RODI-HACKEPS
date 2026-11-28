import json
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from PIL import Image

from app.vision.sidewall_parser import parse_sidewall_text
from scripts.read_sidewall import main

_TRANSCRIPT = "205/55 R16 91V DOT 4B2X 3423"
_RESULT = {
    "width_mm": 205, "aspect_ratio": 55, "construction": "R",
    "rim_inches": 16, "load_index": 91, "load_kg": 615,
    "speed_index": "V", "speed_kmh": 240,
    "dot_week": 34, "dot_year": 2023, "confidence": 0.0,
}


def run(capsys, *argv: str) -> list[dict]:
    assert main(list(argv)) == 0
    return json.loads(capsys.readouterr().out)


def png(path: Path) -> Path:
    buffer = BytesIO()
    Image.new("RGB", (16, 16)).save(buffer, format="PNG")
    path.write_bytes(buffer.getvalue())
    return path


def test_level_1_inline_transcript(capsys):
    [element] = run(capsys, "--text", _TRANSCRIPT)

    assert element == {"element": "text-1", "level": 1, "status": "ok", "result": _RESULT}


def test_level_1_missing_dot_requires_correction(tmp_path, capsys):
    (tmp_path / "tire-a.txt").write_text("205/55 R16 91V", encoding="utf-8")

    [element] = run(capsys, str(tmp_path))

    assert element["status"] == "correction_required"
    assert element["result"] is None
    assert element["fields_to_correct"] == ["dot_date"]
    assert element["readable_values"]["width_mm"] == "205"


def test_level_2_photo_is_not_sent_without_allow_flag(tmp_path, capsys):
    photo = png(tmp_path / "sidewall.png")

    with patch("app.vision.sidewall_gemini.HTTPSConnection") as https:
        [element] = run(capsys, str(photo))

    https.assert_not_called()
    assert element["status"] == "error"
    assert element["error"]["code"] == "SIDEWALL_ANALYSIS_UNAVAILABLE"


def test_level_2_photo_with_gemini(tmp_path, capsys):
    photo = png(tmp_path / "sidewall.png")
    readings = parse_sidewall_text(_TRANSCRIPT)

    with patch("app.vision.sidewall.extract_gemini_readings", return_value=readings) as extract:
        [element] = run(capsys, str(photo), "--allow-gemini")

    assert extract.call_args.args[1] == "image/png"
    assert element == {"element": "sidewall.png", "level": 2, "status": "ok", "result": _RESULT}


def test_level_2_undecodable_photo(tmp_path, capsys):
    photo = tmp_path / "broken.jpg"
    photo.write_bytes(b"not an image")

    [element] = run(capsys, str(photo), "--allow-gemini")

    assert element["error"]["code"] == "INVALID_SIDEWALL_IMAGE"


def test_out_dir_writes_one_json_per_element(tmp_path, capsys):
    inputs = tmp_path / "in"
    inputs.mkdir()
    (inputs / "tire-a.txt").write_text(_TRANSCRIPT, encoding="utf-8")
    (inputs / "tire-b.txt").write_text("illegible", encoding="utf-8")
    (inputs / "notes.md").write_text("ignored", encoding="utf-8")
    out = tmp_path / "out"

    elements = run(capsys, str(inputs), "--out-dir", str(out))

    assert [element["element"] for element in elements] == ["tire-a.txt", "tire-b.txt"]
    assert sorted(path.name for path in out.iterdir()) == ["tire-a.json", "tire-b.json"]
    assert json.loads((out / "tire-a.json").read_text(encoding="utf-8"))["result"] == _RESULT
