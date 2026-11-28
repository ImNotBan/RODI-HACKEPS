from dataclasses import dataclass

import cv2
import numpy as np

ONE_EURO_DIAMETER_MM = 23.25
MINIMUM_COIN_MARGIN_RATIO = 0.1
MINIMUM_RING_COLOR_DISTANCE = 10.0
MINIMUM_RING_SATURATION_DELTA = 15.0
MINIMUM_COLORED_RING_FRACTION = 0.65
MAXIMUM_RING_COLOR_SPREAD = 19.0
MINIMUM_UPPER_CIRCUMFERENCE_SUPPORT = 0.35
MINIMUM_WASHED_OUT_CIRCUMFERENCE_SUPPORT = 0.6
MINIMUM_SURFACE_EDGE_STRENGTH = 20.0
MAXIMUM_UNCALIBRATED_CONFIDENCE = 0.85


class CoinNotDetectedError(ValueError):
    """Raised when the coin or tread surface cannot be read reliably."""


@dataclass(frozen=True)
class CoinDepthEstimate:
    depth_mm: float
    center_px: tuple[int, int]
    radius_px: int
    surface_y_px: int
    confidence: float


@dataclass(frozen=True)
class _CoinCandidate:
    score: float
    center_x: int
    center_y: int
    radius: int


def _local_peaks(profile: np.ndarray, *, limit: int = 12) -> list[int]:
    """Return the strongest local maxima in a one-dimensional edge profile."""
    kernel = np.array([1, 2, 3, 2, 1], dtype=np.float32) / 9
    smoothed = np.convolve(profile, kernel, mode="same")
    peak_indices = np.flatnonzero(
        (smoothed[1:-1] >= smoothed[:-2])
        & (smoothed[1:-1] >= smoothed[2:])
    ) + 1
    return sorted(peak_indices, key=lambda index: smoothed[index], reverse=True)[:limit]


def _upper_circumference_support(
    edges: np.ndarray,
    *,
    center_x: int,
    center_y: int,
    radius: int,
) -> float:
    """Measure how much of a candidate's visible upper outline has an edge."""
    height, width = edges.shape
    radial_tolerance = max(3, round(radius * 0.025))
    supported_angles = 0
    sampled_angles = 0
    for angle in np.linspace(np.pi, 2 * np.pi, 180, endpoint=False):
        has_edge = False
        has_sample = False
        for radial_delta in range(-radial_tolerance, radial_tolerance + 1):
            sample_radius = radius + radial_delta
            x = round(center_x + sample_radius * np.cos(angle))
            y = round(center_y + sample_radius * np.sin(angle))
            if not (0 <= x < width and 0 <= y < height):
                continue
            has_sample = True
            has_edge = has_edge or bool(edges[y, x])
        if has_sample:
            sampled_angles += 1
            supported_angles += int(has_edge)
    if not sampled_angles:
        return 0.0
    return supported_angles / sampled_angles


def _estimate_surface_from_adjacent_tread(
    gray: np.ndarray,
    *,
    center_x: int,
    center_y: int,
    radius: int,
) -> tuple[int, float]:
    """Estimate the tread surface from matching edges beside the coin."""
    height, width = gray.shape
    # Keep both strips outside the coin silhouette so embossing and the coin's
    # own lower arc cannot be mistaken for the tread surface.
    inner_offset = round(radius * 1.05)
    outer_offset = round(radius * 1.6)
    left_start = max(0, center_x - outer_offset)
    left_end = max(0, center_x - inner_offset)
    right_start = min(width, center_x + inner_offset)
    right_end = min(width, center_x + outer_offset)
    y_start = max(0, center_y + round(radius * 0.1))
    y_end = min(height, center_y + radius + 1)

    if (
        left_end - left_start < 8
        or right_end - right_start < 8
        or y_end - y_start < 8
    ):
        raise CoinNotDetectedError(
            "Not enough tread is visible beside the coin; widen the crop."
        )

    vertical_edges = np.abs(cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3))
    left_profile = np.mean(vertical_edges[y_start:y_end, left_start:left_end], axis=1)
    right_profile = np.mean(
        vertical_edges[y_start:y_end, right_start:right_end], axis=1
    )
    left_peaks = _local_peaks(left_profile)
    right_peaks = _local_peaks(right_profile)
    maximum_delta = max(8, round(radius * 0.1))

    pairs: list[tuple[float, int, int]] = []
    for left_peak in left_peaks:
        for right_peak in right_peaks:
            delta = abs(left_peak - right_peak)
            if delta > maximum_delta:
                continue
            left_strength = float(left_profile[left_peak])
            right_strength = float(right_profile[right_peak])
            if min(left_strength, right_strength) < MINIMUM_SURFACE_EDGE_STRENGTH:
                continue
            score = left_strength + right_strength - 2 * delta
            pairs.append((score, left_peak, right_peak))

    if not pairs:
        raise CoinNotDetectedError(
            "Tread surface edge is not visible on both sides of the coin."
        )

    _, left_peak, right_peak = max(pairs, key=lambda pair: pair[0])
    surface_y = round(y_start + (left_peak + right_peak) / 2)
    agreement = 1.0 - abs(left_peak - right_peak) / maximum_delta
    return surface_y, agreement


def depth_from_coin_geometry(
    *, center_y_px: float, radius_px: float, surface_y_px: float
) -> float:
    """Convert the occluded part of a one-euro coin into millimetres."""
    if radius_px <= 0:
        raise ValueError("radius_px must be positive")
    hidden_px = center_y_px + radius_px - surface_y_px
    if hidden_px < 0 or hidden_px > radius_px:
        raise ValueError("surface must intersect the lower half of the coin")
    return hidden_px * ONE_EURO_DIAMETER_MM / (2 * radius_px)


def estimate_coin_depth(image_bgr: np.ndarray) -> CoinDepthEstimate:
    """Estimate tread depth from a tightly cropped one-euro coin photo.

    The coin must be face-on, vertical and inserted into the groove. The tread
    surface must occlude the lower part of the coin.
    """
    if not isinstance(image_bgr, np.ndarray) or image_bgr.ndim != 3 or image_bgr.shape[2] != 3:
        raise TypeError("image_bgr must be a BGR image with shape (height, width, 3)")
    if image_bgr.size == 0:
        raise ValueError("image_bgr cannot be empty")

    height, width = image_bgr.shape[:2]
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (9, 9), 2)
    edges = cv2.Canny(blurred, 50, 100)
    image_scale = min(height, width)
    circle_batches: list[np.ndarray] = []
    hough_configurations = (
        (1.2, image_scale // 8, 30, max(12, image_scale // 20)),
        (1.1, image_scale // 12, 20, max(12, image_scale // 24)),
    )
    for dp, minimum_distance, accumulator_threshold, minimum_radius in hough_configurations:
        maximum_radius = max(minimum_radius + 1, image_scale // 3)
        circles = cv2.HoughCircles(
            blurred,
            cv2.HOUGH_GRADIENT,
            dp=dp,
            minDist=minimum_distance,
            param1=100,
            param2=accumulator_threshold,
            minRadius=minimum_radius,
            maxRadius=maximum_radius,
        )
        if circles is not None:
            circle_batches.append(np.round(circles[0]).astype(int))

    if not circle_batches:
        raise CoinNotDetectedError("No one-euro coin circle detected; crop closer and avoid glare.")

    candidates: list[np.ndarray] = []
    for candidate in np.concatenate(circle_batches):
        center_x, center_y, radius = candidate
        duplicate = any(
            np.hypot(center_x - existing[0], center_y - existing[1])
            < min(radius, existing[2]) * 0.25
            and abs(radius - existing[2]) < min(radius, existing[2]) * 0.2
            for existing in candidates
        )
        if not duplicate:
            candidates.append(candidate)
    hsv = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
    lab = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    y_grid, x_grid = np.ogrid[:height, :width]
    scored_candidates: list[_CoinCandidate] = []
    for center_x, center_y, radius in candidates:
        margin = min(
            center_x - radius,
            center_y - radius,
            width - center_x - radius,
            height - center_y - radius,
        )
        if margin / radius < MINIMUM_COIN_MARGIN_RATIO:
            continue

        outline_support = _upper_circumference_support(
            edges,
            center_x=int(center_x),
            center_y=int(center_y),
            radius=int(radius),
        )
        if outline_support < MINIMUM_UPPER_CIRCUMFERENCE_SUPPORT:
            continue

        squared_distance = (x_grid - center_x) ** 2 + (y_grid - center_y) ** 2
        visible_half = y_grid <= center_y
        annulus = (
            (squared_distance >= (radius * 0.70) ** 2)
            & (squared_distance <= (radius * 0.95) ** 2)
            & visible_half
        )
        inner_disc = (squared_distance <= (radius * 0.50) ** 2) & visible_half
        if not np.any(annulus) or not np.any(inner_disc):
            continue

        annulus_lab = lab[annulus]
        inner_lab = lab[inner_disc]
        color_distance = float(
            np.linalg.norm(np.mean(annulus_lab, axis=0) - np.mean(inner_lab, axis=0))
        )
        annulus_saturation = hsv[:, :, 1][annulus]
        inner_saturation = hsv[:, :, 1][inner_disc]
        saturation_delta = float(
            np.mean(annulus_saturation) - np.mean(inner_saturation)
        )
        colored_fraction = float(
            np.mean(annulus_saturation > np.median(inner_saturation) + 10)
        )
        color_spread = float(np.mean(np.std(annulus_lab, axis=0)))

        has_bimetallic_ring = not (
            color_distance < MINIMUM_RING_COLOR_DISTANCE
            or saturation_delta < MINIMUM_RING_SATURATION_DELTA
            or colored_fraction < MINIMUM_COLORED_RING_FRACTION
            or color_spread > MAXIMUM_RING_COLOR_SPREAD
        )
        has_washed_out_ring = (
            outline_support >= MINIMUM_WASHED_OUT_CIRCUMFERENCE_SUPPORT
            and saturation_delta >= 5.0
            and colored_fraction >= 0.35
            and color_spread <= 25.0
        )
        if not (has_bimetallic_ring or has_washed_out_ring):
            continue

        score = (
            colored_fraction * 100
            + saturation_delta
            + color_distance
            - color_spread
            + outline_support * 50
        )
        scored_candidates.append(
            _CoinCandidate(
                score=score,
                center_x=int(center_x),
                center_y=int(center_y),
                radius=int(radius),
            )
        )

    if not scored_candidates:
        raise CoinNotDetectedError("No readable coin ring detected.")
    scored_candidates.sort(key=lambda candidate: candidate.score, reverse=True)
    best_candidate = scored_candidates[0]
    best_score = best_candidate.score
    center_x = best_candidate.center_x
    center_y = best_candidate.center_y
    radius = best_candidate.radius
    if not (0 <= center_x < width and 0 <= center_y < height):
        raise CoinNotDetectedError("Detected circle centre is outside the image.")

    surface_y, surface_agreement = _estimate_surface_from_adjacent_tread(
        gray,
        center_x=center_x,
        center_y=center_y,
        radius=radius,
    )
    hidden_pixels = center_y + radius - surface_y
    minimum_occlusion = max(4, round(radius * 0.03))
    if hidden_pixels < minimum_occlusion:
        raise CoinNotDetectedError(
            "Tread surface is indistinguishable from the coin bottom; "
            "capture the coin face-on with the lens at tread height."
        )
    try:
        depth_mm = depth_from_coin_geometry(
            center_y_px=center_y,
            radius_px=radius,
            surface_y_px=surface_y,
        )
    except ValueError as error:
        raise CoinNotDetectedError(str(error)) from error

    second_score = scored_candidates[1].score if len(scored_candidates) > 1 else 0.0
    if second_score:
        ring_confidence = min(1.0, (best_score - second_score) / (best_score * 0.25))
    else:
        ring_confidence = 1.0
    confidence = min(
        MAXIMUM_UNCALIBRATED_CONFIDENCE,
        0.7 * surface_agreement + 0.3 * ring_confidence,
    )
    return CoinDepthEstimate(
        depth_mm=round(depth_mm, 2),
        center_px=(int(center_x), int(center_y)),
        radius_px=int(radius),
        surface_y_px=surface_y,
        confidence=round(confidence, 3),
    )


def annotate_coin_estimate(
    image_bgr: np.ndarray, estimate: CoinDepthEstimate
) -> np.ndarray:
    """Draw the inferred coin and tread surface for visual verification."""
    annotated = image_bgr.copy()
    center = estimate.center_px
    cv2.circle(annotated, center, estimate.radius_px, (0, 255, 0), 3)
    cv2.circle(annotated, center, 4, (255, 0, 0), -1)
    cv2.line(
        annotated,
        (max(0, center[0] - estimate.radius_px), estimate.surface_y_px),
        (min(annotated.shape[1] - 1, center[0] + estimate.radius_px), estimate.surface_y_px),
        (0, 0, 255),
        3,
    )
    cv2.putText(
        annotated,
        f"{estimate.depth_mm:.2f} mm",
        (max(0, center[0] - estimate.radius_px), max(25, center[1] - estimate.radius_px - 10)),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.8,
        (0, 255, 0),
        2,
        cv2.LINE_AA,
    )
    return annotated
