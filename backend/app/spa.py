"""Serve the built frontend without changing the API application contract."""

from pathlib import Path

from fastapi import FastAPI
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.staticfiles import StaticFiles
from starlette.types import Scope


class SpaStaticFiles(StaticFiles):
    """Static files with an index fallback for extensionless frontend routes."""

    async def get_response(self, path: str, scope: Scope):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as error:
            # Edmon: Starlette returns OS separators ("api\\x" on Windows).
            normalized = path.replace("\\", "/")
            is_api_path = normalized == "api" or normalized.startswith("api/")
            is_frontend_navigation = (
                error.status_code == 404
                and scope["method"] in {"GET", "HEAD"}
                and not is_api_path
                and Path(path).suffix == ""
            )
            if not is_frontend_navigation:
                raise
            return await super().get_response("index.html", scope)


def mount_spa(application: FastAPI, directory: Path) -> None:
    """Mount a production Vite build after all explicit API routes."""
    index = directory / "index.html"
    if not index.is_file():
        raise RuntimeError(
            f"Frontend build not found at {index}. Run `npm run build` before deployment."
        )
    application.mount("/", SpaStaticFiles(directory=directory, html=True), name="frontend")
