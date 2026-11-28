from dataclasses import dataclass

import cv2
import numpy as np

PROBE_BAND_MM = 0.5
PROBE_BAND_COUNT = 16
PROBE_HUES = tuple(round(index * 180 / PROBE_BAND_COUNT) % 180 for index in range(PROBE_BAND_COUNT))


class ProbeNotDetectedError(ValueError):
    """Raised when a calibrated probe cannot be read reliably."""


@dataclass(frozen=True)
class ProbeDepthEstimate:
    depth_mm: float
    first_visible_band: int
    resolution_mm: float
    confidence: float
    visible_bands: tuple[int, ...]


def _circular_hue_distance(hue: np.ndarray, target: int) -> np.ndarray:
    delta = np.abs(hue.astype(np.int16) - target)
    return np.minimum(delta, 180 - delta)


def estimate_probe_depth(
    image_bgr: np.ndarray,
    *,
    hue_tolerance: int = 6,
    min_saturation: int = 100,
    min_value: int = 70,
    min_pixels_per_band: int = 30,
    min_consecutive_bands: int = 3,
) -> ProbeDepthEstimate:
    """Estimate insertion depth from the first visible colour band.

    The physical strip has unique 0.5 mm hue bands starting at its tip. Bands
    below the tread surface are occluded. This baseline expects a tight crop,
    saturated colours, and at least three consecutive visible bands.
    """
    if not isinstance(image_bgr, np.ndarray) or image_bgr.ndim != 3 or image_bgr.shape[2] != 3:
        raise TypeError("image_bgr must be a BGR image with shape (height, width, 3)")
    if image_bgr.size == 0:
        raise ValueError("image_bgr cannot be empty")
    if hue_tolerance < 0 or min_pixels_per_band <= 0 or min_consecutive_bands <= 0:
        raise ValueError("detection thresholds must be positive")

    hsv = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2HSV)
    hue, saturation, value = cv2.split(hsv)
    chromatic = (saturation >= min_saturation) & (value >= min_value)

    counts: list[int] = []
    centroids: list[tuple[float, float] | None] = []
    for expected_hue in PROBE_HUES:
        matches = chromatic & (_circular_hue_distance(hue, expected_hue) <= hue_tolerance)
        y_coords, x_coords = np.nonzero(matches)
        counts.append(len(x_coords))
        centroids.append(
            (float(np.median(x_coords)), float(np.median(y_coords)))
            if len(x_coords) >= min_pixels_per_band
            else None
        )

    visible = tuple(index for index, count in enumerate(counts) if count >= min_pixels_per_band)
    visible_set = set(visible)

    first_visible: int | None = None
    for candidate in range(PROBE_BAND_COUNT - min_consecutive_bands + 1):
        required = tuple(range(candidate, candidate + min_consecutive_bands))
        required_centroids = [centroids[index] for index in required]
        if not all(index in visible_set for index in required):
            continue

        points = [point for point in required_centroids if point is not None]
        x_positions = [point[0] for point in points]
        y_positions = [point[1] for point in points]
        ordered_from_tip = all(
            y_positions[index] > y_positions[index + 1]
            for index in range(len(y_positions) - 1)
        )
        narrow_enough = max(x_positions) - min(x_positions) <= max(12, image_bgr.shape[1] * 0.35)
        if ordered_from_tip and narrow_enough:
            first_visible = candidate
            break

    if first_visible is None:
        raise ProbeNotDetectedError(
            "No readable calibrated probe found; capture a tighter, well-lit image."
        )

    expected_visible = PROBE_BAND_COUNT - first_visible
    detected_from_surface = sum(index in visible_set for index in range(first_visible, PROBE_BAND_COUNT))
    confidence = detected_from_surface / expected_visible

    # The occlusion lies somewhere inside the first visible 0.5 mm band.
    # Its centre is the least-biased discrete estimate; real error must be
    # established against a depth gauge.
    depth_mm = (first_visible + 0.5) * PROBE_BAND_MM

    return ProbeDepthEstimate(
        depth_mm=depth_mm,
        first_visible_band=first_visible,
        resolution_mm=PROBE_BAND_MM,
        confidence=round(confidence, 3),
        visible_bands=visible,
    )
