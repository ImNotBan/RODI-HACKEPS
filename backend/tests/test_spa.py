from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.spa import mount_spa


def _deployed_app(tmp_path: Path) -> TestClient:
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<h1>Rodi Vision</h1>", encoding="utf-8")
    (dist / "assets" / "app.js").write_text("export {}", encoding="utf-8")

    application = FastAPI()

    @application.get("/api/health")
    def health():
        return {"status": "ok"}

    mount_spa(application, dist)
    return TestClient(application)


def test_serves_root_and_static_asset(tmp_path: Path) -> None:
    client = _deployed_app(tmp_path)

    assert client.get("/").text == "<h1>Rodi Vision</h1>"
    assert client.get("/assets/app.js").text == "export {}"


def test_frontend_deep_link_falls_back_to_index(tmp_path: Path) -> None:
    response = _deployed_app(tmp_path).get("/informe?document=client")

    assert response.status_code == 200
    assert response.text == "<h1>Rodi Vision</h1>"


def test_api_routes_are_not_replaced_by_frontend(tmp_path: Path) -> None:
    client = _deployed_app(tmp_path)

    assert client.get("/api/health").json() == {"status": "ok"}
    missing = client.get("/api/does-not-exist")
    assert missing.status_code == 404
    assert missing.headers["content-type"].startswith("application/json")


def test_missing_asset_stays_missing(tmp_path: Path) -> None:
    response = _deployed_app(tmp_path).get("/assets/missing.js")

    assert response.status_code == 404


def test_mount_requires_a_frontend_build(tmp_path: Path) -> None:
    application = FastAPI()

    try:
        mount_spa(application, tmp_path / "missing")
    except RuntimeError as error:
        assert "Frontend build not found" in str(error)
    else:  # pragma: no cover - makes the failure explicit without pytest-specific helpers.
        raise AssertionError("mount_spa should reject a missing build")
