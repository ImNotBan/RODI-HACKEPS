import base64
import json
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.contracts import DamageEvidence, DamageResult, ReportResult
from app.main import app
from app.vision.damage_gemini import DamageGeminiError, request_gemini_damage_report
from app.vision.damages import DamageAnalysis, analyze_damage_video

client = TestClient(app)


def test_damage_contract_rejects_inconsistent_evidence_flag() -> None:
    with pytest.raises(ValidationError, match="evidence_available"):
        DamageResult(
            id="damage-001",
            damage_type="scratch",
            location="front_bumper",
            severity="low",
            description="Ratllada visible.",
            evidence_available=True,
            evidence=None,
            confidence=0.0,
        )


class FakeFiles:
    def __init__(self, *, states: list[str]):
        self.states = iter(states)
        self.deleted: list[str] = []
        self.upload_calls: list[dict[str, object]] = []

    @staticmethod
    def _file(state: str):
        return SimpleNamespace(
            name="files/walkaround",
            uri="https://generativelanguage.googleapis.com/v1beta/files/walkaround",
            mime_type="video/x-msvideo",
            state=SimpleNamespace(name=state),
        )

    def upload(self, **kwargs):
        self.upload_calls.append(kwargs)
        return self._file(next(self.states))

    def get(self, *, name: str):
        assert name == "files/walkaround"
        return self._file(next(self.states))

    def delete(self, *, name: str):
        self.deleted.append(name)


class FakeInteractions:
    def __init__(self, output_text: str):
        self.output_text = output_text
        self.calls: list[dict[str, object]] = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(output_text=self.output_text)


class FakeGeminiClient:
    def __init__(self, *, states: list[str], output_text: str):
        self.files = FakeFiles(states=states)
        self.interactions = FakeInteractions(output_text)


def make_video(path: Path, *, seconds: float = 2.0) -> None:
    fps = 5.0
    writer = cv2.VideoWriter(
        str(path), cv2.VideoWriter_fourcc(*"MJPG"), fps, (96, 64)
    )
    assert writer.isOpened()
    for frame_number in range(round(seconds * fps)):
        frame = np.full((64, 96, 3), 30 + frame_number, dtype=np.uint8)
        cv2.line(frame, (20, 32), (75, 32), (230, 230, 230), 2)
        writer.write(frame)
    writer.release()


def gemini_payload(*, timestamp_seconds: float = 0.6) -> str:
    return json.dumps(
        {
            "damages": [
                {
                    "damage_type": "scratch",
                    "location": "front_bumper",
                    "severity": "low",
                    "description": "Ratllada visible al para-xocs davanter.",
                    "timestamp_seconds": timestamp_seconds,
                }
            ]
        }
    )


def test_video_pipeline_returns_validated_report_and_local_evidence(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    video_path = tmp_path / "walkaround.avi"
    make_video(video_path)
    fake = FakeGeminiClient(states=["PROCESSING", "ACTIVE"], output_text=gemini_payload())
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_VIDEO_MODEL", "gemini-test")

    analysis = analyze_damage_video(
        video_path,
        "video/x-msvideo",
        authorized_for_gemini=True,
        client_factory=lambda api_key: fake,
        sleep=lambda _: None,
    )

    assert fake.files.deleted == ["files/walkaround"]
    assert fake.interactions.calls[0]["model"] == "gemini-test"
    interaction_input = fake.interactions.calls[0]["input"]
    assert interaction_input[0]["type"] == "video"
    assert interaction_input[0]["processing"]["type"] == "static"
    assert interaction_input[0]["processing"]["fps"] == 2.0
    assert interaction_input[1]["type"] == "text"
    assert fake.interactions.calls[0]["response_format"]["mime_type"] == "application/json"
    assert fake.interactions.calls[0]["response_format"]["schema"]["required"] == ["damages"]
    assert fake.interactions.calls[0]["store"] is False
    assert len(analysis.damages) == 1
    damage = analysis.damages[0]
    assert damage.id == "damage-001"
    assert damage.confidence == 0.0
    assert damage.evidence_available is True
    assert damage.evidence is not None
    assert damage.evidence.timestamp_seconds == 0.6
    assert base64.b64decode(damage.evidence.image_base64).startswith(b"\xff\xd8")
    assert analysis.report.overall_status == "attention"
    assert "possible dany" in analysis.report.summary.lower()
    assert "revis" in analysis.report.recommendations[0].lower()


def test_gemini_file_is_deleted_when_structured_output_is_invalid(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    video_path = tmp_path / "walkaround.avi"
    video_path.write_bytes(b"synthetic")
    fake = FakeGeminiClient(states=["ACTIVE"], output_text="not-json")
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_VIDEO_MODEL", "gemini-test")

    with pytest.raises(DamageGeminiError):
        request_gemini_damage_report(
            video_path,
            "video/x-msvideo",
            authorized_for_gemini=True,
            client_factory=lambda api_key: fake,
        )

    assert fake.files.deleted == ["files/walkaround"]


def test_gemini_authorization_is_checked_before_creating_a_client(
    tmp_path: Path,
) -> None:
    video_path = tmp_path / "walkaround.avi"
    video_path.write_bytes(b"synthetic")
    factory_called = False

    def client_factory(api_key: str):
        nonlocal factory_called
        factory_called = True
        raise AssertionError("client must not be created")

    with pytest.raises(DamageGeminiError, match="authorized"):
        request_gemini_damage_report(
            video_path,
            "video/x-msvideo",
            authorized_for_gemini=False,
            client_factory=client_factory,
        )

    assert factory_called is False


def test_timestamp_outside_video_is_rejected(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    video_path = tmp_path / "walkaround.avi"
    make_video(video_path, seconds=1.0)
    fake = FakeGeminiClient(states=["ACTIVE"], output_text=gemini_payload(timestamp_seconds=20.0))
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_VIDEO_MODEL", "gemini-test")

    with pytest.raises(DamageGeminiError, match="timestamp"):
        analyze_damage_video(
            video_path,
            "video/x-msvideo",
            authorized_for_gemini=True,
            client_factory=lambda api_key: fake,
        )


def test_invalid_video_is_rejected_before_creating_a_gemini_client(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    video_path = tmp_path / "invalid.avi"
    video_path.write_bytes(b"not-a-video")
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_VIDEO_MODEL", "gemini-test")
    factory_called = False

    def client_factory(api_key: str):
        nonlocal factory_called
        factory_called = True
        raise AssertionError("client must not be created")

    with pytest.raises(DamageGeminiError, match="decode"):
        analyze_damage_video(
            video_path,
            "video/x-msvideo",
            authorized_for_gemini=True,
            client_factory=client_factory,
        )

    assert factory_called is False


def test_enabled_damage_endpoint_returns_real_report_and_removes_temp_file(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seen_path: Path | None = None

    def fake_analysis(path: Path, mime_type: str, *, authorized_for_gemini: bool):
        nonlocal seen_path
        seen_path = path
        assert path.exists()
        assert mime_type == "video/mp4"
        assert authorized_for_gemini is True
        damage = DamageResult(
            id="damage-001",
            damage_type="scratch",
            location="front_bumper",
            severity="low",
            description="Ratllada visible.",
            evidence_available=True,
            evidence=DamageEvidence(
                timestamp_seconds=1.25,
                mime_type="image/jpeg",
                image_base64="/9j/",
            ),
            confidence=0.0,
        )
        return DamageAnalysis(
            damages=[damage],
            report=ReportResult(
                overall_status="attention",
                summary="S'ha identificat un possible dany visible.",
                recommendations=["Revisar manualment el fotograma indicat."],
            ),
        )

    monkeypatch.setenv("DAMAGE_GEMINI_ENABLED", "1")
    monkeypatch.setattr("app.main.damages.analyze_damage_video", fake_analysis)
    response = client.post(
        "/api/analyze/damages",
        files={"file": ("walkaround.mp4", BytesIO(b"synthetic-video"), "video/mp4")},
    )

    assert response.status_code == 200
    assert response.json()["mock"] is False
    assert response.json()["result"][0]["evidence"]["timestamp_seconds"] == 1.25
    assert response.json()["report"]["overall_status"] == "attention"
    assert seen_path is not None
    assert seen_path.exists() is False


@pytest.mark.parametrize(
    ("upload_mime_type", "gemini_mime_type"),
    [
        ("video/quicktime", "video/mov"),
        ("video/x-msvideo", "video/avi"),
        ("video/x-ms-wmv", "video/wmv"),
    ],
)
def test_enabled_damage_endpoint_normalizes_provider_mime_aliases(
    upload_mime_type: str,
    gemini_mime_type: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seen_mime_type: str | None = None

    def fake_analysis(path: Path, mime_type: str, *, authorized_for_gemini: bool):
        nonlocal seen_mime_type
        assert path.exists()
        assert authorized_for_gemini is True
        seen_mime_type = mime_type
        return DamageAnalysis(
            damages=[],
            report=ReportResult(
                overall_status="ok",
                summary="No s'han identificat danys visibles.",
                recommendations=["Revisar visualment el vehicle."],
            ),
        )

    monkeypatch.setenv("DAMAGE_GEMINI_ENABLED", "1")
    monkeypatch.setattr("app.main.damages.analyze_damage_video", fake_analysis)
    response = client.post(
        "/api/analyze/damages",
        files={"file": ("walkaround.mov", b"synthetic-video", upload_mime_type)},
    )

    assert response.status_code == 200
    assert response.json()["mock"] is False
    assert seen_mime_type == gemini_mime_type


def test_enabled_damage_endpoint_removes_temp_file_when_analysis_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    seen_path: Path | None = None

    def failing_analysis(path: Path, mime_type: str, *, authorized_for_gemini: bool):
        nonlocal seen_path
        seen_path = path
        assert path.exists()
        raise DamageGeminiError("synthetic provider failure")

    monkeypatch.setenv("DAMAGE_GEMINI_ENABLED", "1")
    monkeypatch.setattr("app.main.damages.analyze_damage_video", failing_analysis)
    response = client.post(
        "/api/analyze/damages",
        files={"file": ("walkaround.mp4", b"synthetic-video", "video/mp4")},
    )

    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "DAMAGE_ANALYSIS_UNAVAILABLE"
    assert seen_path is not None
    assert seen_path.exists() is False


def test_enabled_damage_endpoint_enforces_size_limit_and_removes_temp_file(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("DAMAGE_GEMINI_ENABLED", "1")
    monkeypatch.setattr("app.main._DAMAGE_VIDEO_LIMIT", 3)
    monkeypatch.setattr("app.main.tempfile.tempdir", str(tmp_path))

    response = client.post(
        "/api/analyze/damages",
        files={"file": ("walkaround.mp4", b"1234", "video/mp4")},
    )

    assert response.status_code == 413
    assert response.json()["detail"]["code"] == "DAMAGE_VIDEO_TOO_LARGE"
    assert list(tmp_path.iterdir()) == []


def test_enabled_damage_endpoint_rejects_unsupported_video_type(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DAMAGE_GEMINI_ENABLED", "1")
    response = client.post(
        "/api/analyze/damages",
        files={"file": ("walkaround.ogv", b"synthetic-video", "video/ogg")},
    )

    assert response.status_code == 415
    assert response.json()["detail"]["code"] == "UNSUPPORTED_DAMAGE_VIDEO_TYPE"


def test_certainty_and_box_become_contract_fields(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A doubtful finding stays in the report (to verify with the customer) and its box
    becomes a frame region in fractions; a degenerate box is dropped, not the finding."""
    video_path = tmp_path / "walkaround.avi"
    make_video(video_path)
    payload = json.dumps(
        {
            "damages": [
                {
                    "damage_type": "cop",
                    "location": "para-xocs posterior, cantonada dreta",
                    "severity": "medium",
                    "description": "Cop amb deformació.",
                    "timestamp_seconds": 0.6,
                    "certainty": "confirmed",
                    "box_2d": [250, 100, 750, 500],
                },
                {
                    "damage_type": "rascada",
                    "location": "porta del maleter, a l'esquerra del logotip",
                    "severity": "low",
                    "description": "Possible rascada superficial.",
                    "timestamp_seconds": 0.6,
                    "certainty": "possible",
                    "box_2d": [500, 500, 400, 600],
                },
            ]
        }
    )
    fake = FakeGeminiClient(states=["ACTIVE"], output_text=payload)
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_VIDEO_MODEL", "gemini-test")

    analysis = analyze_damage_video(
        video_path,
        "video/x-msvideo",
        authorized_for_gemini=True,
        client_factory=lambda api_key: fake,
        sleep=lambda _: None,
    )

    clear, doubtful = analysis.damages
    assert clear.certainty == "confirmed"
    assert clear.evidence is not None and clear.evidence.region is not None
    region = clear.evidence.region
    assert (region.x, region.y, region.width, region.height) == (0.1, 0.25, 0.4, 0.5)
    assert doubtful.certainty == "possible"
    assert doubtful.evidence is not None and doubtful.evidence.region is None
    assert "1 és dubtós" in analysis.report.summary


def test_findings_without_certainty_default_to_confirmed() -> None:
    from app.vision.damage_gemini import GeminiDamageReport

    report = GeminiDamageReport.model_validate_json(gemini_payload())
    assert report.damages[0].certainty == "confirmed"
    assert report.damages[0].box_2d is None
