import os
from typing import Annotated

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .algorithms.probe import ProbeNotDetectedError
from .algorithms.tread import (
    REQUIRED_ZONES,
    UnresolvedTreadThresholdError,
    decode_image,
    measure_tread,
)
from .mock_data import get_mock_inspection
from .vision import sidewall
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


@app.get("/api/health")
def health() -> dict[str, str | bool]:
    return {"status": "ok", "mock": True}


@app.get("/api/mock/inspection")
def mock_inspection():
    return get_mock_inspection()


@app.post("/api/analyze/sidewall")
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


@app.post("/api/analyze/sidewall/manual")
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


@app.post("/api/analyze/tread")
async def analyze_tread(files: Annotated[list[UploadFile], File()]):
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

    try:
        images = {
            zone: decode_image(await file.read())
            for zone, file in zip(REQUIRED_ZONES, files, strict=True)
        }
        result = measure_tread(images)
    except ProbeNotDetectedError as error:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "TREAD_ANALYSIS_FAILED",
                "message": str(error),
            },
        ) from error
    except UnresolvedTreadThresholdError as error:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "TREAD_CLASSIFICATION_PENDING",
                "message": str(error),
            },
        ) from error
    except ValueError as error:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "INVALID_TREAD_IMAGE",
                "message": str(error),
            },
        ) from error

    return {
        "mock": False,
        "filenames": [file.filename for file in files],
        "result": result,
    }


@app.post("/api/analyze/damages")
def analyze_damages(file: Annotated[UploadFile, File()]):
    _validate_media(file, allow_video=True)
    inspection = get_mock_inspection()
    return {
        "mock": True,
        "filename": file.filename,
        "result": inspection.damages,
    }
