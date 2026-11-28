from typing import Annotated

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .mock_data import get_mock_inspection


app = FastAPI(
    title="Rodi Vision Mock API",
    version="0.1.0",
    description="Synthetic API contract for frontend integration.",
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
def analyze_tread(files: Annotated[list[UploadFile], File()]):
    if not 1 <= len(files) <= 3:
        raise HTTPException(
            status_code=422,
            detail={
                "code": "INVALID_IMAGE_COUNT",
                "message": "Upload between one and three tread images.",
            },
        )
    for file in files:
        _validate_media(file)

    inspection = get_mock_inspection()
    return {
        "mock": True,
        "filenames": [file.filename for file in files],
        "result": inspection.tires[0].tread,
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
