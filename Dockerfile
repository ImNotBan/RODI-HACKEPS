FROM node:22-alpine AS frontend-builder

WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build


FROM python:3.12-slim-bookworm AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000

WORKDIR /srv/backend

RUN useradd --create-home --uid 10001 appuser

COPY backend/requirements.txt backend/requirements-vision.txt ./
RUN python -m pip install --no-cache-dir --requirement requirements-vision.txt

COPY --chown=appuser:appuser backend/app ./app
COPY --chown=appuser:appuser backend/scripts ./scripts
# OCR local de matrícules: models públics d'OpenCV Zoo, verificats per SHA-256
RUN python -m scripts.download_plate_models
COPY --from=frontend-builder --chown=appuser:appuser /build/frontend/dist /srv/frontend/dist

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD python -c "import os, urllib.request; urllib.request.urlopen('http://127.0.0.1:%s/api/health' % os.getenv('PORT', '8000'), timeout=3)"

CMD ["sh", "-c", "exec uvicorn app.deploy:app --host 0.0.0.0 --port \"${PORT:-8000}\" --workers 1"]
