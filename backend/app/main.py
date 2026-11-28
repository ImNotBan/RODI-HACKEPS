from typing import Annotated

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .algorithms.probe import ProbeNotDetectedError
from .algorithms.tread import (
    REQUIRED_ZONES,
    UnresolvedTreadThresholdError,
    decode_image,
    measure_tread,
)
from .mock_data import get_mock_inspection

app = FastAPI(
    title="Rodi Vision API",
    version="0.2.0",
    description="MVP API with synthetic and experimental vision results.",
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
    _validate_media(file)
    inspection = get_mock_inspection()
    return {
        "mock": True,
        "filename": file.filename,
        "result": inspection.tires[0].sidewall,
    }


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
