"""Production ASGI entrypoint: API and the PWA on one HTTPS origin."""

import os
from pathlib import Path

from .main import app
from .spa import mount_spa

_DEFAULT_FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
_FRONTEND_DIST = Path(os.getenv("RODI_FRONTEND_DIST", _DEFAULT_FRONTEND_DIST))

mount_spa(app, _FRONTEND_DIST)
