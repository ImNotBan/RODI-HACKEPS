from collections.abc import Mapping
from math import isclose
from typing import Literal

import cv2
import numpy as np

from app.contracts import TreadResult, TreadStatus

from .probe import ProbeDepthEstimate, estimate_probe_depth

Zone = Literal["inner", "center", "outer"]
REQUIRED_ZONES: tuple[Zone, ...] = ("inner", "center", "outer")


class UnresolvedTreadThresholdError(ValueError):
    """The organisers have not resolved the exact classification at 4.0 mm."""


def decode_image(image_bytes: bytes) -> np.ndarray:
    if not image_bytes:
        raise ValueError("image_bytes cannot be empty")
    encoded = np.frombuffer(image_bytes, dtype=np.uint8)
    image = cv2.imdecode(encoded, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("image_bytes are not a supported image")
    return image


def classify_tread_depth(depth_mm: float) -> TreadStatus:
    if not np.isfinite(depth_mm) or depth_mm < 0:
        raise ValueError("depth_mm must be a finite non-negative value")
    if depth_mm < 1.6:
        return "illegal"
    if depth_mm < 3.0:
        return "replace"
    if depth_mm < 4.0:
        return "plan"
    if isclose(depth_mm, 4.0, abs_tol=1e-9):
        raise UnresolvedTreadThresholdError(
            "The exact status at 4.0 mm is pending confirmation from RODI."
        )
    return "ok"


def assemble_tread_result(measurements: Mapping[Zone, ProbeDepthEstimate]) -> TreadResult:
    missing = [zone for zone in REQUIRED_ZONES if zone not in measurements]
    if missing:
        raise ValueError(f"Missing tread zones: {', '.join(missing)}")

    depths = {zone: measurements[zone].depth_mm for zone in REQUIRED_ZONES}
    minimum_mm = min(depths.values())
    confidence = min(measurements[zone].confidence for zone in REQUIRED_ZONES)

    return TreadResult(
        inner_mm=depths["inner"],
        center_mm=depths["center"],
        outer_mm=depths["outer"],
        minimum_mm=minimum_mm,
        status=classify_tread_depth(minimum_mm),
        confidence=confidence,
    )


def measure_tread(images: Mapping[Zone, np.ndarray]) -> TreadResult:
    """Measure three tread zones using the experimental colour probe.

    This function is intentionally independent from FastAPI. It is not ready
    for production integration until a held-out physical eval reaches the
    documented MAE gate.
    """
    measurements = {zone: estimate_probe_depth(images[zone]) for zone in REQUIRED_ZONES if zone in images}
    return assemble_tread_result(measurements)
