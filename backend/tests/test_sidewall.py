import json
from io import BytesIO
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from app.vision.sidewall_parser import parse_sidewall_text

client = TestClient(app)
_TRANSCRIPT = "205/55 R16 91V DOT 4B2X 3423"


def test_photo_analysis_and_manual_correction(monkeypatch):
    monkeypatch.setenv("SIDEWALL_GEMINI_ENABLED", "1")
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-test")
    image = BytesIO()
    Image.new("RGB", (16, 16)).save(image, format="PNG")
    readings = parse_sidewall_text(_TRANSCRIPT)
    response = Mock(status=200)

    def gemini_response():
        return json.dumps({
            "status": "completed",
            "steps": [{
                "type": "model_output",
                "content": [{"type": "text", "text": json.dumps(readings)}],
            }],
        }).encode()

    response.read.side_effect = gemini_response
    with patch("app.vision.sidewall_gemini.HTTPSConnection") as https:
        connection = https.return_value
        connection.getresponse.return_value = response
        files = {"file": ("sidewall.png", image.getvalue(), "image/png")}
        complete = client.post("/api/analyze/sidewall", files=files)
        assert complete.status_code == 200
        assert complete.json() == {
            "mock": False,
            "filename": "sidewall.png",
            "result": {
                "width_mm": 205, "aspect_ratio": 55, "construction": "R",
                "rim_inches": 16, "load_index": 91, "load_kg": 615,
                "speed_index": "V", "speed_kmh": 240,
                "dot_week": 34, "dot_year": 2023, "confidence": 0.0,
            },
        }
        assert connection.request.call_args.args == (
            "POST", "/v1beta/interactions"
        )
        request_payload = json.loads(connection.request.call_args.kwargs["body"])
        assert request_payload["model"] == "gemini-test"
        assert request_payload["input"][1]["type"] == "image"
        assert request_payload["response_format"]["mime_type"] == "application/json"
        assert request_payload["store"] is False
        readings["dot_date"] = {"text": None, "status": "unclear"}
        incomplete = client.post("/api/analyze/sidewall", files=files)
        response.status = 429
        unavailable = client.post("/api/analyze/sidewall", files=files)

    assert unavailable.status_code == 503
    assert unavailable.json()["detail"]["code"] == "SIDEWALL_ANALYSIS_UNAVAILABLE"
    assert incomplete.status_code == 422
    detail = incomplete.json()["detail"]
    assert detail["code"] == "SIDEWALL_CORRECTION_REQUIRED"
    assert [entry["field"] for entry in detail["fields"]] == ["dot_date"]
    assert "opposite side" in detail["fields"][0]["message"]
    corrected = client.post("/api/analyze/sidewall/manual", json={
        "filename": "sidewall.png",
        "values": {**detail["readable_values"], "dot_date": "1624", "load_index": "94"},
    })
    assert corrected.status_code == 200
    result = corrected.json()["result"]
    assert (result["dot_week"], result["dot_year"], result["load_kg"]) == (16, 2024, 670)


def test_manual_transcript_rejects_invalid_dot_and_never_sends_image():
    with patch("app.vision.sidewall_gemini.HTTPSConnection") as https:
        incomplete = client.post("/api/analyze/sidewall/manual", json={
            "transcript": "1234 205/55R16 91V DOT 0024",
        })
        complete = client.post("/api/analyze/sidewall/manual", json={
            "transcript": _TRANSCRIPT,
            "values": {"speed_index": "h"},
        })
        https.assert_not_called()

    assert incomplete.status_code == 422
    assert [entry["field"] for entry in incomplete.json()["detail"]["fields"]] == ["dot_date"]
    assert complete.status_code == 200
    assert complete.json()["result"]["speed_kmh"] == 210


def test_conflicting_size_and_unrelated_number_are_unresolved():
    readings = parse_sidewall_text("205/55R16 91V 215/55R16 91V 3423")
    assert readings["width_mm"]["status"] == "unclear"
    assert readings["aspect_ratio"]["text"] == "55"
    assert readings["dot_date"]["status"] == "not_found"
