import cv2
import numpy as np
from fastapi.testclient import TestClient

from app.algorithms.probe import PROBE_BAND_COUNT, PROBE_HUES
from app.main import app

client = TestClient(app)


def synthetic_probe_bytes(first_visible_band: int, *, band_height: int = 16) -> bytes:
    height = PROBE_BAND_COUNT * band_height
    image = np.zeros((height, 80, 3), dtype=np.uint8)
    for index in range(first_visible_band, PROBE_BAND_COUNT):
        hsv_colour = np.uint8([[[PROBE_HUES[index], 230, 240]]])
        bgr_colour = cv2.cvtColor(hsv_colour, cv2.COLOR_HSV2BGR)[0, 0].tolist()
        y_start = height - ((index + 1) * band_height)
        y_end = height - (index * band_height)
        image[y_start:y_end, 20:60] = bgr_colour

    encoded, buffer = cv2.imencode(".png", image)
    assert encoded
    return buffer.tobytes()


def test_health_reports_mock_mode() -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "mock": True}


def test_mock_inspection_contains_complete_visual_contract() -> None:
    response = client.get("/api/mock/inspection")
    payload = response.json()

    assert response.status_code == 200
    assert payload["mock"] is True
    assert payload["vehicle"]["plate"] == "0000-XXX"
    assert payload["vehicle"]["mileage_km"] == 84210
    assert payload["inspection"]["id"] == "demo-rodi-001"
    assert len(payload["tires"]) == 4
    assert len(payload["damages"]) == 2
    assert payload["report"]["overall_status"] == "attention"


def test_sidewall_accepts_an_image() -> None:
    response = client.post(
        "/api/analyze/sidewall",
        files={"file": ("sidewall.jpg", b"synthetic-image", "image/jpeg")},
    )

    assert response.status_code == 200
    assert response.json()["mock"] is True
    assert response.json()["result"]["width_mm"] == 205


def test_sidewall_rejects_non_image_files() -> None:
    response = client.post(
        "/api/analyze/sidewall",
        files={"file": ("notes.txt", b"not-an-image", "text/plain")},
    )

    assert response.status_code == 415
    assert response.json()["detail"]["code"] == "UNSUPPORTED_MEDIA_TYPE"


def test_tread_analyzes_three_ordered_images() -> None:
    response = client.post(
        "/api/analyze/tread",
        files=[
            ("files", ("inner.png", synthetic_probe_bytes(3), "image/png")),
            ("files", ("center.png", synthetic_probe_bytes(5), "image/png")),
            ("files", ("outer.png", synthetic_probe_bytes(7), "image/png")),
        ],
    )

    assert response.status_code == 200
    assert response.json() == {
        "mock": False,
        "filenames": ["inner.png", "center.png", "outer.png"],
        "result": {
            "inner_mm": 1.75,
            "center_mm": 2.75,
            "outer_mm": 3.75,
            "minimum_mm": 1.75,
            "status": "replace",
            "confidence": 1.0,
        },
    }


def test_tread_rejects_fewer_than_three_images() -> None:
    response = client.post(
        "/api/analyze/tread",
        files=[("files", ("inner.png", synthetic_probe_bytes(3), "image/png"))],
    )

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "INVALID_IMAGE_COUNT"


def test_tread_rejects_more_than_three_images() -> None:
    response = client.post(
        "/api/analyze/tread",
        files=[
            ("files", (f"{index}.jpg", b"image", "image/jpeg"))
            for index in range(4)
        ],
    )

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "INVALID_IMAGE_COUNT"


def test_tread_rejects_invalid_image_bytes() -> None:
    response = client.post(
        "/api/analyze/tread",
        files=[
            ("files", ("inner.jpg", b"not-an-image", "image/jpeg")),
            ("files", ("center.png", synthetic_probe_bytes(5), "image/png")),
            ("files", ("outer.png", synthetic_probe_bytes(7), "image/png")),
        ],
    )

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "INVALID_TREAD_IMAGE"


def test_tread_reports_when_probe_is_not_detected() -> None:
    blank_image = np.zeros((256, 80, 3), dtype=np.uint8)
    encoded, buffer = cv2.imencode(".png", blank_image)
    assert encoded

    response = client.post(
        "/api/analyze/tread",
        files=[
            ("files", ("inner.png", buffer.tobytes(), "image/png")),
            ("files", ("center.png", synthetic_probe_bytes(5), "image/png")),
            ("files", ("outer.png", synthetic_probe_bytes(7), "image/png")),
        ],
    )

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "TREAD_ANALYSIS_FAILED"


def test_damage_analysis_accepts_video() -> None:
    response = client.post(
        "/api/analyze/damages",
        files={"file": ("walkaround.mp4", b"synthetic-video", "video/mp4")},
    )

    assert response.status_code == 200
    assert response.json()["mock"] is True
    assert len(response.json()["result"]) == 2
