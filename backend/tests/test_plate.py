import tempfile

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_plate_contract_and_no_disk(monkeypatch):
    """CON-02, SEC-02/03: even uploads above default spool limit stay in RAM."""
    def forbidden(*args, **kwargs):
        raise AssertionError("Plate photo must never roll over to disk")
    monkeypatch.setattr(tempfile.SpooledTemporaryFile, "rollover", forbidden)
    monkeypatch.setenv("SIDEWALL_GEMINI_ENABLED", "1")
    response = client.post('/api/analyze/plate', files={'image': ('plate.jpg', b'x' * 2_000_000, 'image/jpeg')})
    assert response.status_code == 200
    assert response.json() == {'plate': '0000BBB', 'confidence': 0.65, 'mock': True}
    schema = client.get('/openapi.json').json()
    assert schema['paths']['/api/analyze/plate']['post']['responses']['200']['content']['application/json']['schema'] == {'$ref': '#/components/schemas/PlateAnalysisResponse'}


@pytest.mark.parametrize('field,content,mime,status', [
    ('image', b'', 'image/jpeg', 200),
    ('file', b'x', 'image/jpeg', 422),
    ('image', b'x', 'text/plain', 415),
])
def test_plate_input(field, content, mime, status):
    response = client.post('/api/analyze/plate', files={field: ('synthetic', content, mime)})
    assert response.status_code == status
    if status == 200:
        assert response.json() == {'plate': None, 'confidence': 0.65, 'mock': True}


def test_plate_bounds_body_before_parsing(monkeypatch):
    monkeypatch.setattr('app.plate_upload.MAX_BODY', 100)
    response = client.post('/api/analyze/plate', files={'image': ('plate.jpg', b'x' * 101, 'image/jpeg')})
    assert response.status_code == 413
