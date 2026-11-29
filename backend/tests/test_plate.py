import tempfile

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.vision import plate as plate_ocr

client = TestClient(app)


@pytest.fixture
def no_models(monkeypatch, tmp_path):
    """Without the OCR models the endpoint answers as a simulation, without any plate."""
    monkeypatch.setattr(plate_ocr, "MODELS_DIR", tmp_path)


def test_plate_contract_and_no_disk(monkeypatch, no_models):
    """CON-02, SEC-02/03: even uploads above default spool limit stay in RAM."""
    def forbidden(*args, **kwargs):
        raise AssertionError("Plate photo must never roll over to disk")
    monkeypatch.setattr(tempfile.SpooledTemporaryFile, "rollover", forbidden)
    monkeypatch.setenv("SIDEWALL_GEMINI_ENABLED", "1")
    response = client.post('/api/analyze/plate', files={'image': ('plate.jpg', b'x' * 2_000_000, 'image/jpeg')})
    assert response.status_code == 200
    assert response.json() == {'plate': None, 'confidence': 0.0, 'mock': True}
    schema = client.get('/openapi.json').json()
    assert schema['paths']['/api/analyze/plate']['post']['responses']['200']['content']['application/json']['schema'] == {'$ref': '#/components/schemas/PlateAnalysisResponse'}


@pytest.mark.parametrize('field,content,mime,status', [
    ('image', b'', 'image/jpeg', 200),
    ('file', b'x', 'image/jpeg', 422),
    ('image', b'x', 'text/plain', 415),
])
def test_plate_input(field, content, mime, status, no_models):
    response = client.post('/api/analyze/plate', files={field: ('synthetic', content, mime)})
    assert response.status_code == status
    if status == 200:
        assert response.json() == {'plate': None, 'confidence': 0.0, 'mock': True}


def test_plate_bounds_body_before_parsing(monkeypatch):
    monkeypatch.setattr('app.plate_upload.MAX_BODY', 100)
    response = client.post('/api/analyze/plate', files={'image': ('plate.jpg', b'x' * 101, 'image/jpeg')})
    assert response.status_code == 413


def _synthetic_plate_jpeg(text: str) -> bytes:
    """A made-up plate drawn with OpenCV: never a real vehicle (SEC-02)."""
    image = np.full((480, 640, 3), 60, np.uint8)
    cv2.rectangle(image, (120, 200), (520, 290), (235, 235, 235), -1)
    cv2.rectangle(image, (120, 200), (150, 290), (153, 51, 0), -1)
    cv2.putText(image, text, (165, 268), cv2.FONT_HERSHEY_DUPLEX, 2.0, (15, 15, 15), 5, cv2.LINE_AA)
    return cv2.imencode('.jpg', image)[1].tobytes()


needs_models = pytest.mark.skipif(
    not plate_ocr.models_available(), reason="OCR models not downloaded (python -m scripts.download_plate_models)"
)


@needs_models
def test_local_ocr_reads_a_synthetic_plate(monkeypatch):
    def forbidden(*args, **kwargs):
        raise AssertionError("Plate photo must never roll over to disk")
    monkeypatch.setattr(tempfile.SpooledTemporaryFile, "rollover", forbidden)
    response = client.post('/api/analyze/plate', files={'image': ('plate.jpg', _synthetic_plate_jpeg('4827 KLM'), 'image/jpeg')})
    assert response.status_code == 200
    body = response.json()
    assert body['plate'] == '4827KLM'
    assert body['mock'] is False
    assert 0 < body['confidence'] <= 1


@needs_models
@pytest.mark.parametrize('content', [
    b'',
    b'not an image',
    cv2.imencode('.png', np.full((300, 400, 3), 128, np.uint8))[1].tobytes(),
])
def test_local_ocr_without_a_plate_returns_null(content):
    response = client.post('/api/analyze/plate', files={'image': ('plate.png', content, 'image/png')})
    assert response.status_code == 200
    assert response.json() == {'plate': None, 'confidence': 0.0, 'mock': False}


def test_spanish_window_fixes_only_impossible_characters():
    probs = np.full(8, 0.9, np.float32)
    assert plate_ocr._spanish('E4827KLM', probs)[0] == '4827KLM'
    assert plate_ocr._spanish('482OKLM', probs[:7])[0] == '4820KLM'  # O → 0 in the digits
    assert plate_ocr._spanish('48270LM', probs[:7])[0] == '4827DLM'  # 0 → D in the letters
    assert plate_ocr._spanish('4827AEI', probs[:7]) is None  # vowels are never valid letters
