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


class TreadZonesError(CoinNotDetectedError):
    """One or more zones could not be read; failures maps each zone to its reason."""

    def __init__(self, failures: Mapping[Zone, str]) -> None:
        self.failures: dict[Zone, str] = dict(failures)
        super().__init__("; ".join(f"{zone}: {reason}" for zone, reason in self.failures.items()))


def measure_tread(images: Mapping[Zone, np.ndarray]) -> TreadResult:
    """Measure inner, center and outer grooves from three one-euro coin photos.

    Every zone is analysed. The zones that can be read are returned even when another
    one cannot; that one is null and failed_zones says why, so only its photo has to be
    retaken or entered by hand. The minimum and status then cover the measured zones.
    Raises TreadZonesError only when no zone can be read.
    """
    missing = [zone for zone in REQUIRED_ZONES if zone not in images]
    if missing:
        raise ValueError(f"Missing tread zones: {', '.join(missing)}")

    measurements: dict[Zone, CoinDepthEstimate] = {}
    failures: dict[Zone, str] = {}
    for zone in REQUIRED_ZONES:
        try:
            measurements[zone] = estimate_coin_depth(images[zone])
        except CoinNotDetectedError as error:
            failures[zone] = str(error)
    if not measurements:
        raise TreadZonesError(failures)
    if not failures:
        return assemble_tread_result(measurements)

    depths = {zone: measurements[zone].depth_mm if zone in measurements else None for zone in REQUIRED_ZONES}
    minimum_mm = min(estimate.depth_mm for estimate in measurements.values())
    return TreadResult(
        inner_mm=depths["inner"],
        center_mm=depths["center"],
        outer_mm=depths["outer"],
        minimum_mm=minimum_mm,
        status=classify_tread_depth(minimum_mm),
        confidence=min(estimate.confidence for estimate in measurements.values()),
        failed_zones=dict(failures),
    )
