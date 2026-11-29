import logging
import os
import tempfile
from datetime import datetime
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .algorithms.coin import CoinNotDetectedError
from .algorithms.tread import REQUIRED_ZONES, decode_image, measure_tread
from .contracts import (
    DamagesAnalysisResponse,
    HealthResponse,
    InspectionResult,
    PlateAnalysisResponse,
    SidewallAnalysisResponse,
    TreadAnalysisResponse,
)
from .mock_data import get_mock_inspection
from .plate_upload import read_plate_image
from .vision import damages, sidewall
from .vision.damage_gemini import DamageGeminiError
from .vision.plate import recognize_plate
from .vision.sidewall_gemini import SidewallGeminiError
from .vision.sidewall_parser import SidewallField, parse_sidewall_text


class ManualSidewallInput(BaseModel):
    filename: str | None = Field(default=None, max_length=255)
    transcript: str = Field(default="", max_length=4096)
    values: dict[SidewallField, Annotated[str, Field(max_length=32)]] = Field(default_factory=dict)

app = FastAPI(
    title="Rodi Vision API",
    version="0.2.0",
    description="MVP API with synthetic, manual, and experimental vision results.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

_DAMAGE_VIDEO_TYPES = {
    "video/3gpp": ".3gp",
    "video/avi": ".avi",
    "video/mp4": ".mp4",
    "video/mov": ".mov",
    "video/mpeg": ".mpeg",
    "video/mpg": ".mpg",
    "video/quicktime": ".mov",
    "video/webm": ".webm",
    "video/wmv": ".wmv",
    "video/x-flv": ".flv",
    "video/x-msvideo": ".avi",
    "video/x-ms-wmv": ".wmv",
}
_GEMINI_DAMAGE_MIME_TYPES = {
    "video/quicktime": "video/mov",
    "video/x-msvideo": "video/avi",
    "video/x-ms-wmv": "video/wmv",
}
_DAMAGE_VIDEO_LIMIT = 250_000_000
_TREAD_IMAGE_LIMIT = 15_000_000
_logger = logging.getLogger("rodi.tread")
_DEBUG_EXTENSIONS = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


def _save_tread_debug(
    uploads: dict[str, tuple[bytes, str]],
    note: str,
    *,
    note_name: str = "reason.txt",
) -> None:
    """Store a tread upload for local debugging, only when TREAD_DEBUG_DIR is set.

    Both failed and measured uploads are stored (reason.txt or result.json), so a
    session with a depth gauge can compare the app with physical readings. Disabled by
    default. The directory must stay outside version control (for example
    data/private/, which is git-ignored) and be deleted after debugging.
    """
    directory = os.getenv("TREAD_DEBUG_DIR")
    if not directory:
        return
    target = Path(directory) / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    target.mkdir(parents=True, exist_ok=True)
    for zone, (data, content_type) in uploads.items():
        (target / f"{zone}{_DEBUG_EXTENSIONS.get(content_type, '.bin')}").write_bytes(data)
    (target / note_name).write_text(f"{note}\n", encoding="utf-8")
    _logger.warning("Tread debug upload saved to %s", target)


def _validate_media(file: UploadFile, *, allow_video: bool = False) -> None:
    content_type = file.content_type or ""
    accepted = content_type.startswith("image/") or (
        allow_video and content_type.startswith("video/")
    )
    if not accepted:
        raise HTTPException(
            status_code=415,
            detail={
                "code": "UNSUPPORTED_MEDIA_TYPE",
                "message": "Upload an image" + (" or video." if allow_video else "."),
            },
        )


@app.get("/api/health", response_model=HealthResponse)
def health() -> dict[str, str | bool]:
    return {"status": "ok", "mock": True}


@app.get("/api/mock/inspection", response_model=InspectionResult)
def mock_inspection():
    return get_mock_inspection()


@app.post("/api/analyze/plate", response_model=PlateAnalysisResponse, openapi_extra={
    "requestBody": {"required": True, "content": {"multipart/form-data": {"schema": {
        "type": "object", "required": ["image"],
        "properties": {"image": {"type": "string", "format": "binary"}},
    }}}},
})
async def analyze_plate(request: Request):
    return recognize_plate(await read_plate_image(request))


@app.post("/api/analyze/sidewall", response_model=SidewallAnalysisResponse)
def analyze_sidewall(file: Annotated[UploadFile, File()]):
    """Read the multipart photo and return the configured sidewall analysis response."""
    _validate_media(file)
    # The server operator enables Gemini only for deployments with approved inputs.
    if os.getenv("SIDEWALL_GEMINI_ENABLED") == "1":
        image_limit = 15_000_000
        image = file.file.read(image_limit + 1)
        if len(image) > image_limit:
            raise HTTPException(
                status_code=413,
                detail={"code": "SIDEWALL_IMAGE_TOO_LARGE", "message": "Upload a smaller photo."},
            )
        try:
            analysis = sidewall.analyze_sidewall(
                image, file.content_type or "", authorized_for_gemini=True
            )
        except SidewallGeminiError:
            raise HTTPException(
                status_code=503,
                detail={
                    "code": "SIDEWALL_ANALYSIS_UNAVAILABLE",
                    "message": "Photo analysis is unavailable. Retry or enter the sidewall markings.",
                },
            ) from None
        return _sidewall_response(analysis, file.filename)

    inspection = get_mock_inspection()
    return {
        "mock": True,
        "filename": file.filename,
        "result": inspection.tires[0].sidewall,
    }


@app.post("/api/analyze/sidewall/manual", response_model=SidewallAnalysisResponse)
def submit_sidewall_markings(payload: ManualSidewallInput):
    """Read the worker's transcript and field entries and return the validated sidewall result."""
    readings = parse_sidewall_text(payload.transcript)
    analysis = sidewall.apply_manual_corrections(readings, payload.values)
    return _sidewall_response(analysis, payload.filename)


def _sidewall_response(analysis: sidewall.SidewallAnalysis, filename: str | None):
    """Map the internal outcome to a complete result or worker-facing correction details."""
    if analysis.result is None:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "SIDEWALL_CORRECTION_REQUIRED",
                "message": "Check and enter the marked sidewall fields.",
                "readable_values": analysis.readable_values,
                "fields": [
                    {"field": field, "message": sidewall.correction_prompt(field)}
                    for field in analysis.fields_to_correct
                ],
            },
        )
    return {"mock": False, "filename": filename, "result": analysis.result}


@app.post("/api/analyze/tread", response_model=TreadAnalysisResponse)
def analyze_tread(
    files: Annotated[list[UploadFile] | None, File()] = None,
):
    files = files or []
    if len(files) != len(REQUIRED_ZONES):
        raise HTTPException(
            status_code=422,
            detail={
                "code": "INVALID_IMAGE_COUNT",
                "message": (
                    "Upload exactly three tread images in inner, center, outer order."
                ),
            },
        )
    for file in files:
        _validate_media(file)

    raw_uploads: dict[str, tuple[bytes, str]] = {}
    try:
        images = {}
        for zone, file in zip(REQUIRED_ZONES, files, strict=True):
            image_bytes = file.file.read(_TREAD_IMAGE_LIMIT + 1)
            raw_uploads[zone] = (image_bytes, file.content_type or "")
            if len(image_bytes) > _TREAD_IMAGE_LIMIT:
                raise HTTPException(
                    status_code=413,
                    detail={
                        "code": "TREAD_IMAGE_TOO_LARGE",
                        "message": (
                            f"{zone}: Upload a tread photo no larger than 15 MB."
                        ),
                    },
                )
            try:
                images[zone] = decode_image(image_bytes)
            except ValueError as error:
                raise ValueError(f"{zone}: {error}") from error
        result = measure_tread(images)
    except CoinNotDetectedError as error:
        # The reason and image sizes are logged. The photos are stored only when the
        # operator sets TREAD_DEBUG_DIR for a local debugging session.
        _logger.warning(
            "Tread analysis failed: %s (image sizes: %s)",
            error,
            {zone: f"{image.shape[1]}x{image.shape[0]}" for zone, image in images.items()},
        )
        _save_tread_debug(raw_uploads, str(error))
        detail: dict[str, object] = {
            "code": "TREAD_ANALYSIS_FAILED",
            "message": str(error),
        }
        failures = getattr(error, "failures", None)
        if failures:
            detail["zones"] = failures
        raise HTTPException(status_code=422, detail=detail) from error
    except ValueError as error:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "INVALID_TREAD_IMAGE",
                "message": str(error),
            },
        ) from error

    _save_tread_debug(raw_uploads, result.model_dump_json(indent=2), note_name="result.json")
    return {
        "mock": False,
        "filenames": [file.filename for file in files],
        "result": result,
    }


def _save_damage_video(file: UploadFile, mime_type: str) -> Path:
    path: Path | None = None
    size = 0
    try:
        with tempfile.NamedTemporaryFile(
            mode="wb", suffix=_DAMAGE_VIDEO_TYPES[mime_type], delete=False
        ) as temporary:
            path = Path(temporary.name)
            while chunk := file.file.read(1024 * 1024):
                size += len(chunk)
                if size > _DAMAGE_VIDEO_LIMIT:
                    raise HTTPException(
                        status_code=413,
                        detail={
                            "code": "DAMAGE_VIDEO_TOO_LARGE",
                            "message": "Upload a video no larger than 250 MB.",
                        },
                    )
                temporary.write(chunk)
    except BaseException:
        if path is not None:
            path.unlink(missing_ok=True)
        raise
    if path is None:  # pragma: no cover - NamedTemporaryFile either returns or raises.
        raise RuntimeError("Could not create the temporary damage video.")
    return path


@app.post("/api/analyze/damages", response_model=DamagesAnalysisResponse)
def analyze_damages(file: Annotated[UploadFile, File()]):
    _validate_media(file, allow_video=True)
    if os.getenv("DAMAGE_GEMINI_ENABLED") == "1":
        mime_type = file.content_type or ""
        if mime_type not in _DAMAGE_VIDEO_TYPES:
            raise HTTPException(
                status_code=415,
                detail={
                    "code": "UNSUPPORTED_DAMAGE_VIDEO_TYPE",
                    "message": "Upload a supported 360-degree vehicle video.",
                },
            )
        video_path = _save_damage_video(file, mime_type)
        try:
            analysis = damages.analyze_damage_video(
                video_path,
                _GEMINI_DAMAGE_MIME_TYPES.get(mime_type, mime_type),
                authorized_for_gemini=True,
            )
        except DamageGeminiError:
            raise HTTPException(
                status_code=503,
                detail={
                    "code": "DAMAGE_ANALYSIS_UNAVAILABLE",
                    "message": "Video analysis is unavailable. Retry or document damages manually.",
                },
            ) from None
        finally:
            video_path.unlink(missing_ok=True)
        return {
            "mock": False,
            "filename": file.filename,
            "result": analysis.damages,
            "report": analysis.report,
        }

    inspection = get_mock_inspection()
    return {
        "mock": True,
        "filename": file.filename,
        "result": inspection.damages,
        "report": inspection.report,
    }
