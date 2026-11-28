from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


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


def test_tread_accepts_up_to_three_images() -> None:
    response = client.post(
        "/api/analyze/tread",
        files=[
            ("files", ("inner.jpg", b"one", "image/jpeg")),
            ("files", ("center.jpg", b"two", "image/jpeg")),
            ("files", ("outer.jpg", b"three", "image/jpeg")),
        ],
    )

    assert response.status_code == 200
    assert response.json()["result"]["minimum_mm"] == 4.6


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


def test_damage_analysis_accepts_video() -> None:
    response = client.post(
        "/api/analyze/damages",
        files={"file": ("walkaround.mp4", b"synthetic-video", "video/mp4")},
    )

    assert response.status_code == 200
    assert response.json()["mock"] is True
    assert len(response.json()["result"]) == 2
