from ..contracts import PlateAnalysisResponse


def recognize_plate(image: bytes) -> PlateAnalysisResponse:
    """Synthetic result only; no filesystem or external services (SEC-02/03)."""
    # TODO(Oriol): connect real local OCR using image bytes, never disk/cloud.
    return PlateAnalysisResponse(plate="0000BBB" if image else None, confidence=0.65, mock=True)
