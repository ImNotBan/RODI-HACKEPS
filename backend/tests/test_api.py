import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def synthetic_coin_bytes(*, depth_mm: float) -> bytes:
    image = np.full((500, 500, 3), 25, dtype=np.uint8)
    center = (250, 210)
    radius = 120
    cv2.circle(image, center, radius, (30, 180, 220), -1)
    cv2.circle(image, center, 65, (190, 190, 190), -1)
    surface_y = round(center[1] + radius - depth_mm * (2 * radius) / 23.25)
    image[surface_y:, :] = 25
    cv2.line(image, (0, surface_y), (499, surface_y), (90, 90, 90), 3)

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
    assert payload["tires"][0]["tread"] == {
        "inner_mm": 4.6,
        "center_mm": 4.8,
        "outer_mm": 4.7,
        "minimum_mm": 4.6,
        "status": "ok",
        "confidence": 0.91,
        "failed_zones": {},
    }
    assert len(payload["damages"]) == 2
    assert payload["damages"][0]["evidence_available"] is False
    assert payload["damages"][0]["evidence"] is None
    assert payload["report"]["overall_status"] == "attention"


def test_openapi_publishes_frontend_response_contracts() -> None:
    schema = client.get("/openapi.json").json()
    expected = {
        ("/api/health", "get"): "HealthResponse",
        ("/api/mock/inspection", "get"): "InspectionResult",
        ("/api/analyze/sidewall", "post"): "SidewallAnalysisResponse",
        ("/api/analyze/sidewall/manual", "post"): "SidewallAnalysisResponse",
        ("/api/analyze/tread", "post"): "TreadAnalysisResponse",
        ("/api/analyze/damages", "post"): "DamagesAnalysisResponse",
    }

    for (path, method), model in expected.items():
        response_schema = schema["paths"][path][method]["responses"]["200"][
            "content"
        ]["application/json"]["schema"]
        assert response_schema == {"$ref": f"#/components/schemas/{model}"}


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


def test_tread_analyzes_inner_center_outer_coin_images() -> None:
    response = client.post(
        "/api/analyze/tread",
        files=[
            (
                "files",
                ("inner.png", synthetic_coin_bytes(depth_mm=4.5), "image/png"),
            ),
            (
                "files",
                ("center.png", synthetic_coin_bytes(depth_mm=3.5), "image/png"),
            ),
            (
                "files",
                ("outer.png", synthetic_coin_bytes(depth_mm=2.5), "image/png"),
            ),
        ],
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["mock"] is False
    assert payload["filenames"] == ["inner.png", "center.png", "outer.png"]
    assert payload["result"]["inner_mm"] == pytest.approx(4.5, abs=0.6)
    assert payload["result"]["center_mm"] == pytest.approx(3.5, abs=0.6)
    assert payload["result"]["outer_mm"] == pytest.approx(2.5, abs=0.6)
    assert payload["result"]["minimum_mm"] == pytest.approx(2.5, abs=0.6)
    assert payload["result"]["status"] == "replace"


@pytest.mark.parametrize("image_count", [0, 1, 4])
def test_tread_requires_exactly_three_images(image_count: int) -> None:
    response = client.post(
        "/api/analyze/tread",
        files=[
            (
                "files",
                (
                    f"tread-{index}.png",
                    synthetic_coin_bytes(depth_mm=4.5),
                    "image/png",
                ),
            )
            for index in range(image_count)
        ],
    )

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "INVALID_IMAGE_COUNT"


def test_tread_rejects_an_oversized_zone_image(monkeypatch) -> None:
    monkeypatch.setattr("app.main._TREAD_IMAGE_LIMIT", 4)

    response = client.post(
        "/api/analyze/tread",
        files=[
            ("files", ("inner.png", b"12345", "image/png")),
            (
                "files",
                ("center.png", synthetic_coin_bytes(depth_mm=3.5), "image/png"),
            ),
            (
                "files",
                ("outer.png", synthetic_coin_bytes(depth_mm=2.5), "image/png"),
            ),
        ],
    )

    assert response.status_code == 413
    assert response.json()["detail"] == {
        "code": "TREAD_IMAGE_TOO_LARGE",
        "message": "inner: Upload a tread photo no larger than 15 MB.",
    }


def test_tread_rejects_invalid_image_bytes() -> None:
    response = client.post(
        "/api/analyze/tread",
        files=[
            (
                "files",
                ("inner.png", synthetic_coin_bytes(depth_mm=4.5), "image/png"),
            ),
            ("files", ("center.jpg", b"not-an-image", "image/jpeg")),
            (
                "files",
                ("outer.png", synthetic_coin_bytes(depth_mm=2.5), "image/png"),
            ),
        ],
    )

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "INVALID_TREAD_IMAGE"
    assert "center" in response.json()["detail"]["message"]


def test_tread_reports_when_coin_is_not_detected() -> None:
    blank_image = np.zeros((256, 80, 3), dtype=np.uint8)
    encoded, buffer = cv2.imencode(".png", blank_image)
    assert encoded

    response = client.post(
        "/api/analyze/tread",
        files=[
            (
                "files",
                ("inner.png", synthetic_coin_bytes(depth_mm=4.5), "image/png"),
            ),
            ("files", ("center.png", buffer.tobytes(), "image/png")),
            (
                "files",
                ("outer.png", synthetic_coin_bytes(depth_mm=2.5), "image/png"),
            ),
        ],
    )

    # The readable zones are returned; the unreadable one is null with its reason.
    assert response.status_code == 200
    result = response.json()["result"]
    assert result["center_mm"] is None
    assert result["inner_mm"] == pytest.approx(4.5, abs=0.6)
    assert result["outer_mm"] == pytest.approx(2.5, abs=0.6)
    assert result["minimum_mm"] == pytest.approx(result["outer_mm"])
    assert list(result["failed_zones"]) == ["center"]


def test_tread_fails_only_when_no_zone_can_be_read() -> None:
    response = client.post("/api/analyze/tread", files=_blank_tread_upload())

    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail["code"] == "TREAD_ANALYSIS_FAILED"
    assert sorted(detail["zones"]) == ["center", "inner", "outer"]
    assert detail["message"].startswith("inner: ")


def _blank_tread_upload() -> list:
    blank_image = np.zeros((256, 80, 3), dtype=np.uint8)
    encoded, buffer = cv2.imencode(".png", blank_image)
    assert encoded
    return [("files", (f"{zone}.png", buffer.tobytes(), "image/png")) for zone in ("inner", "center", "outer")]


def test_damage_analysis_accepts_video() -> None:
    response = client.post(
        "/api/analyze/damages",
        files={"file": ("walkaround.mp4", b"synthetic-video", "video/mp4")},
    )

    assert response.status_code == 200
    assert response.json()["mock"] is True
    assert len(response.json()["result"]) == 2


def _failing_tread_upload() -> list:
    blank_image = np.zeros((256, 80, 3), dtype=np.uint8)
    encoded, buffer = cv2.imencode(".png", blank_image)
    assert encoded
    return [
        ("files", ("inner.png", synthetic_coin_bytes(depth_mm=4.5), "image/png")),
        ("files", ("center.png", buffer.tobytes(), "image/png")),
        ("files", ("outer.png", synthetic_coin_bytes(depth_mm=2.5), "image/png")),
    ]


def test_tread_debug_saves_failed_uploads_only_when_enabled(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("TREAD_DEBUG_DIR", str(tmp_path))

    response = client.post("/api/analyze/tread", files=_blank_tread_upload())

    assert response.status_code == 422
    [saved] = list(tmp_path.iterdir())
    assert sorted(path.name for path in saved.iterdir()) == [
        "center.png",
        "inner.png",
        "outer.png",
        "reason.txt",
    ]
    assert (saved / "reason.txt").read_text(encoding="utf-8").startswith("inner:")


def test_tread_debug_stores_nothing_by_default(tmp_path, monkeypatch) -> None:
    monkeypatch.delenv("TREAD_DEBUG_DIR", raising=False)
    monkeypatch.chdir(tmp_path)

    response = client.post("/api/analyze/tread", files=_failing_tread_upload())

    assert response.status_code == 200
    assert list(tmp_path.iterdir()) == []


def test_tread_partial_result_lists_each_unreadable_zone() -> None:
    blank_image = np.zeros((256, 80, 3), dtype=np.uint8)
    encoded, buffer = cv2.imencode(".png", blank_image)
    assert encoded

    response = client.post(
        "/api/analyze/tread",
        files=[
            ("files", ("inner.png", buffer.tobytes(), "image/png")),
            ("files", ("center.png", synthetic_coin_bytes(depth_mm=3.5), "image/png")),
            ("files", ("outer.png", buffer.tobytes(), "image/png")),
        ],
    )

    assert response.status_code == 200
    result = response.json()["result"]
    assert sorted(result["failed_zones"]) == ["inner", "outer"]
    assert result["inner_mm"] is None and result["outer_mm"] is None
    assert result["center_mm"] == pytest.approx(3.5, abs=0.6)
    assert result["minimum_mm"] == result["center_mm"]


def test_tread_debug_also_saves_measured_uploads(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("TREAD_DEBUG_DIR", str(tmp_path))

    response = client.post(
        "/api/analyze/tread",
        files=[
            ("files", ("inner.png", synthetic_coin_bytes(depth_mm=4.5), "image/png")),
            ("files", ("center.png", synthetic_coin_bytes(depth_mm=3.5), "image/png")),
            ("files", ("outer.png", synthetic_coin_bytes(depth_mm=2.5), "image/png")),
        ],
    )

    assert response.status_code == 200
    [saved] = list(tmp_path.iterdir())
    assert sorted(path.name for path in saved.iterdir()) == [
        "center.png",
        "inner.png",
        "outer.png",
        "result.json",
    ]
    assert '"minimum_mm"' in (saved / "result.json").read_text(encoding="utf-8")
