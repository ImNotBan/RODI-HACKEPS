"""Bounded, memory-only multipart parsing for private plate photos (SEC-02)."""
from fastapi import HTTPException, Request
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser

MAX_BODY = 16_000_000


async def read_plate_image(request: Request) -> bytes:
    if not request.headers.get("content-type", "").startswith("multipart/form-data"):
        raise HTTPException(415, detail={"code": "UNSUPPORTED_MEDIA_TYPE", "message": "Upload multipart image."})
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_BODY:
            raise HTTPException(413, detail={"code": "PLATE_IMAGE_TOO_LARGE", "message": "Upload a smaller photo (multipart limit 16 MB)."})
        body.extend(chunk)

    async def stream():
        yield bytes(body)

    parser = MultiPartParser(request.headers, stream(), max_files=1, max_fields=0)
    # Body already bounded: no uploaded file can reach the disk rollover threshold.
    parser.spool_max_size = MAX_BODY + 1
    try:
        form = await parser.parse()
    except MultiPartException:
        raise HTTPException(422, detail={"code": "INVALID_PLATE_IMAGE", "message": "Upload one image field."}) from None
    try:
        image = form.get("image")
        if not isinstance(image, UploadFile):
            raise HTTPException(422, detail={"code": "INVALID_PLATE_IMAGE", "message": "Missing image field."})
        if not (image.content_type or "").startswith("image/"):
            raise HTTPException(415, detail={"code": "UNSUPPORTED_MEDIA_TYPE", "message": "Upload an image."})
        return await image.read()
    finally:
        await form.close()
