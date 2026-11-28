from collections.abc import Mapping
from typing import Literal

import cv2
import numpy as np

from app.contracts import TreadResult, TreadStatus

from .coin import CoinDepthEstimate, CoinNotDetectedError, estimate_coin_depth

Zone = Literal["inner", "center", "outer"]
REQUIRED_ZONES: tuple[Zone, ...] = ("inner", "center", "outer")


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
    return "ok"


def assemble_tread_result(
    measurements: Mapping[Zone, CoinDepthEstimate],
) -> TreadResult:
    """Combine three zone measurements and classify the least tread remaining."""
    missing = [zone for zone in REQUIRED_ZONES if zone not in measurements]
    if missing:
        raise ValueError(f"Missing tread zones: {', '.join(missing)}")

    depths = {zone: measurements[zone].depth_mm for zone in REQUIRED_ZONES}
    minimum_mm = min(depths.values())
    return TreadResult(
        inner_mm=depths["inner"],
        center_mm=depths["center"],
        outer_mm=depths["outer"],
        minimum_mm=minimum_mm,
        status=classify_tread_depth(minimum_mm),
        confidence=min(measurements[zone].confidence for zone in REQUIRED_ZONES),
    )


def measure_tread(images: Mapping[Zone, np.ndarray]) -> TreadResult:
    """Measure inner, center and outer grooves from three one-euro coin photos."""
    missing = [zone for zone in REQUIRED_ZONES if zone not in images]
    if missing:
        raise ValueError(f"Missing tread zones: {', '.join(missing)}")

    measurements: dict[Zone, CoinDepthEstimate] = {}
    for zone in REQUIRED_ZONES:
        try:
            measurements[zone] = estimate_coin_depth(images[zone])
        except CoinNotDetectedError as error:
            raise CoinNotDetectedError(f"{zone}: {error}") from error
    return assemble_tread_result(measurements)
