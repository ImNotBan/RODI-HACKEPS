import math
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
# Phone roll accepted when fitting the tread surface line.
MAXIMUM_ROLL_DEGREES = 12.0
SURFACE_BANDS_PER_SIDE = 4
# A one-euro coin seen as an ellipse flatter than this is leaning too much to trust.
MINIMUM_AXIS_RATIO = 0.8
MINIMUM_ELLIPSE_POINTS = 30
MINIMUM_ELLIPSE_ANGULAR_COVERAGE = 0.4


class CoinNotDetectedError(ValueError):
    """Raised when the coin or tread surface cannot be read reliably."""


@dataclass(frozen=True)
class CoinDepthEstimate:
    depth_mm: float
    center_px: tuple[int, int]
    # Semi-major axis of the coin outline: the axis that keeps the true diameter.
    radius_px: int
    # Tread surface line evaluated below the coin centre.
    surface_y_px: int
    confidence: float
    # Image slope (dy/dx) of the tread surface line; non-zero when the phone is rolled.
    surface_slope: float = 0.0
    # Minor/major axis ratio of the outline; below 1 when the coin leans in the groove.
    axis_ratio: float = 1.0


@dataclass(frozen=True)
class _SurfaceLine:
    """Tread surface as an image line y = y_at_center + slope * (x - center_x)."""

    center_x: float
    y_at_center: float
    slope: float
    agreement: float

    def y_at(self, x: float | np.ndarray) -> float | np.ndarray:
        return self.y_at_center + self.slope * (x - self.center_x)


@dataclass(frozen=True)
class _CoinOutline:
    """Coin outline as an ellipse; a face-on coin has equal semi-axes."""

    center_x: float
    center_y: float
    semi_major: float
    semi_minor: float
    # Direction of the major axis in radians.
    major_angle: float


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


def _band_ranges(start: int, end: int) -> list[tuple[int, int]]:
    """Split a strip into narrow column bands so a slanted edge stays sharp in each."""
    edges = np.linspace(start, end, SURFACE_BANDS_PER_SIDE + 1)
    bands = [(round(edges[i]), round(edges[i + 1])) for i in range(SURFACE_BANDS_PER_SIDE)]
    return [(a, b) for a, b in bands if b - a >= 2]


def _smoothed(profile: np.ndarray) -> np.ndarray:
    kernel = np.array([1, 2, 3, 2, 1], dtype=np.float32) / 9
    return np.convolve(profile, kernel, mode="same")


def _subpixel_peak(profile: np.ndarray, index: int) -> float:
    """Refine an integer peak with a parabola through its neighbours."""
    if not 0 < index < len(profile) - 1:
        return float(index)
    left, middle, right = profile[index - 1], profile[index], profile[index + 1]
    denominator = left - 2 * middle + right
    if denominator >= 0:
        return float(index)
    return index + 0.5 * float(left - right) / float(denominator)


def _estimate_surface_line(
    gray: np.ndarray,
    *,
    center_x: int,
    center_y: int,
    radius: int,
) -> _SurfaceLine:
    """Fit the tread surface line from edges on both sides of the coin.

    The line may be slanted (phone roll up to MAXIMUM_ROLL_DEGREES). Each side is split
    into narrow bands; candidate lines join an edge peak next to the coin on the left
    with one on the right, are scored by the edge support across every band, and the
    best one is refined with a least-squares fit through the sub-pixel band peaks.
    """
    height, width = gray.shape
    # Keep both strips outside the coin silhouette so embossing and the coin's
    # own lower arc cannot be mistaken for the tread surface.
    inner_offset = round(radius * 1.05)
    outer_offset = round(radius * 1.6)
    left_start = max(0, center_x - outer_offset)
    left_end = max(0, center_x - inner_offset)
    right_start = min(width, center_x + inner_offset)
    right_end = min(width, center_x + outer_offset)
    maximum_slope = math.tan(math.radians(MAXIMUM_ROLL_DEGREES))
    roll_margin = math.ceil(maximum_slope * outer_offset)
    y_start = max(0, center_y + round(radius * 0.1) - roll_margin)
    y_end = min(height, center_y + radius + 1 + roll_margin)

    if (
        left_end - left_start < 8
        or right_end - right_start < 8
        or y_end - y_start < 8
    ):
        raise CoinNotDetectedError(
            "Not enough tread is visible beside the coin; widen the crop."
        )

    vertical_edges = np.abs(cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3))
    left_bands = _band_ranges(left_start, left_end)
    right_bands = _band_ranges(right_start, right_end)
    bands = [(start, end, "left") for start, end in left_bands] + [
        (start, end, "right") for start, end in right_bands
    ]
    band_x = np.array([(start + end - 1) / 2 for start, end, _ in bands])
    profiles = [
        _smoothed(np.mean(vertical_edges[y_start:y_end, start:end], axis=1))
        for start, end, _ in bands
    ]
    tolerance = max(2, round(radius * 0.02))

    def support(band: int, y: float) -> tuple[float, int]:
        """Strongest edge of a band within the tolerance around an image row."""
        profile = profiles[band]
        row = round(y) - y_start
        low = max(0, row - tolerance)
        high = min(len(profile), row + tolerance + 1)
        if low >= high:
            return 0.0, -1
        index = low + int(np.argmax(profile[low:high]))
        return float(profile[index]), index

    # Candidate peaks come from the bands closest to the coin on each side.
    left_inner = len(left_bands) - 1
    right_inner = len(left_bands)
    left_peaks = _local_peaks(profiles[left_inner])
    right_peaks = _local_peaks(profiles[right_inner])
    span = band_x[right_inner] - band_x[left_inner]

    best: tuple[float, float, float] | None = None
    for left_peak in left_peaks:
        for right_peak in right_peaks:
            if min(
                profiles[left_inner][left_peak], profiles[right_inner][right_peak]
            ) < MINIMUM_SURFACE_EDGE_STRENGTH:
                continue
            slope = (right_peak - left_peak) / span
            if abs(slope) > maximum_slope:
                continue
            intercept = y_start + left_peak - slope * band_x[left_inner]
            score = sum(
                support(band, intercept + slope * band_x[band])[0]
                for band in range(len(bands))
            )
            if best is None or score > best[0]:
                best = (score, slope, intercept)

    if best is None:
        raise CoinNotDetectedError(
            "Tread surface edge is not visible on both sides of the coin."
        )

    _, slope, intercept = best
    xs: list[float] = []
    ys: list[float] = []
    sides: set[str] = set()
    for band, (_, _, side) in enumerate(bands):
        strength, index = support(band, intercept + slope * band_x[band])
        if strength < MINIMUM_SURFACE_EDGE_STRENGTH or index < 0:
            continue
        xs.append(float(band_x[band]))
        ys.append(y_start + _subpixel_peak(profiles[band], index))
        sides.add(side)

    if sides == {"left", "right"} and len(xs) >= 2:
        slope, intercept = (float(value) for value in np.polyfit(xs, ys, 1))
    if abs(slope) > maximum_slope:
        raise CoinNotDetectedError(
            "Tread surface is too slanted; hold the phone level with the tread."
        )
    residuals = np.asarray(ys) - (intercept + slope * np.asarray(xs))
    rms = float(np.sqrt(np.mean(residuals**2))) if len(xs) else float(tolerance)
    coverage = len(xs) / len(bands)
    agreement = coverage * max(0.0, 1.0 - rms / max(1.5, radius * 0.03))
    return _SurfaceLine(
        center_x=float(center_x),
        y_at_center=intercept + slope * center_x,
        slope=slope,
        agreement=agreement,
    )


def _fit_coin_outline(
    edges: np.ndarray,
    *,
    center_x: int,
    center_y: int,
    radius: int,
    surface: _SurfaceLine,
) -> _CoinOutline | None:
    """Refine the Hough circle into an ellipse using the visible outline edges.

    A coin leaning inside the groove appears squashed perpendicular to the tread; the
    major axis still spans the true diameter, so it sets the millimetre scale. Returns
    None when the visible outline does not support a fit near the detected coin: an
    unverified circle must not be turned into a measurement.
    """
    height, width = edges.shape
    reach = round(radius * 1.3)
    x0, x1 = max(0, center_x - reach), min(width, center_x + reach + 1)
    y0, y1 = max(0, center_y - reach), min(height, center_y + reach + 1)
    ys, xs = np.nonzero(edges[y0:y1, x0:x1])
    xs = xs.astype(np.float64) + x0
    ys = ys.astype(np.float64) + y0
    # Only the visible outline counts: points above the surface line, so the
    # occluding tread edge cannot pull the fit.
    normal_scale = math.sqrt(1 + surface.slope**2)
    below_surface = (ys - surface.y_at(xs)) / normal_scale
    margin = max(4.0, radius * 0.05)
    visible = below_surface < -margin
    xs, ys = xs[visible], ys[visible]

    def distance_to_ellipse(
        ex: float, ey: float, semi_w: float, semi_h: float, theta: float
    ) -> np.ndarray:
        """Approximate distance in pixels from every edge point to an ellipse."""
        dx, dy = xs - ex, ys - ey
        along_w = dx * math.cos(theta) + dy * math.sin(theta)
        along_h = -dx * math.sin(theta) + dy * math.cos(theta)
        rho = np.sqrt((along_w / max(semi_w, 1e-6)) ** 2 + (along_h / max(semi_h, 1e-6)) ** 2)
        return np.abs(rho - 1) * (semi_w + semi_h) / 2

    # Start from a wide annulus around the Hough circle, then re-select the edge
    # points around each new ellipse so a squashed outline is followed.
    selected = np.abs(np.hypot(xs - center_x, ys - center_y) - radius) <= radius * 0.25
    inlier_tolerance = max(2.5, radius * 0.025)
    fit: tuple[float, float, float, float, float] | None = None
    for _ in range(4):
        if int(np.count_nonzero(selected)) < MINIMUM_ELLIPSE_POINTS:
            break
        points = np.column_stack([xs[selected], ys[selected]]).astype(np.float32)
        (ex, ey), (axis_w, axis_h), angle_deg = cv2.fitEllipse(points)
        fit = (float(ex), float(ey), axis_w / 2, axis_h / 2, math.radians(angle_deg))
        next_selected = distance_to_ellipse(*fit) <= inlier_tolerance
        if np.array_equal(next_selected, selected):
            break
        selected = next_selected

    if fit is None or int(np.count_nonzero(selected)) < MINIMUM_ELLIPSE_POINTS:
        return None
    ex, ey, semi_w, semi_h, theta = fit
    angles = np.arctan2(ys[selected] - ey, xs[selected] - ex)
    occupied = np.unique(np.floor((angles + np.pi) / (2 * np.pi) * 64).astype(int))
    if len(occupied) / 64 < MINIMUM_ELLIPSE_ANGULAR_COVERAGE:
        return None

    if semi_w >= semi_h:
        semi_major, semi_minor, major_angle = semi_w, semi_h, theta
    else:
        semi_major, semi_minor, major_angle = semi_h, semi_w, theta + math.pi / 2
    # The fit must stay near the detected coin; otherwise it followed other edges.
    plausible = (
        math.hypot(ex - center_x, ey - center_y) <= radius * 0.35
        and radius * 0.8 <= semi_major <= radius * 1.4
    )
    if not plausible:
        return None
    return _CoinOutline(
        center_x=float(ex),
        center_y=float(ey),
        semi_major=float(semi_major),
        semi_minor=float(semi_minor),
        major_angle=float(major_angle),
    )


def _hidden_outline_px(outline: _CoinOutline, surface: _SurfaceLine) -> float:
    """Part of the outline beyond the surface line, measured perpendicular to it."""
    normal_scale = math.sqrt(1 + surface.slope**2)
    normal = (-surface.slope / normal_scale, 1 / normal_scale)
    # Signed distance from the coin centre to the surface line, positive below the centre.
    centre_to_surface = (surface.y_at(outline.center_x) - outline.center_y) / normal_scale
    major = (math.cos(outline.major_angle), math.sin(outline.major_angle))
    minor = (-major[1], major[0])
    extent = math.hypot(
        outline.semi_major * (normal[0] * major[0] + normal[1] * major[1]),
        outline.semi_minor * (normal[0] * minor[0] + normal[1] * minor[1]),
    )
    return extent - centre_to_surface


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

    surface = _estimate_surface_line(
        gray,
        center_x=center_x,
        center_y=center_y,
        radius=radius,
    )
    outline = _fit_coin_outline(
        edges,
        center_x=center_x,
        center_y=center_y,
        radius=radius,
        surface=surface,
    )
    if outline is None:
        raise CoinNotDetectedError(
            "The coin outline is not a clear one-euro circle; it may be tilted, "
            "partly hidden or blurred. Retake it face-on."
        )
    axis_ratio = outline.semi_minor / outline.semi_major
    if axis_ratio < MINIMUM_AXIS_RATIO:
        raise CoinNotDetectedError(
            "The coin appears tilted; insert it upright and photograph it face-on."
        )
    hidden_pixels = _hidden_outline_px(outline, surface)
    if hidden_pixels > outline.semi_major or surface.y_at(outline.center_x) < outline.center_y:
        raise CoinNotDetectedError("surface must intersect the lower half of the coin")
    minimum_occlusion = max(4, round(outline.semi_major * 0.03))
    if hidden_pixels < minimum_occlusion:
        raise CoinNotDetectedError(
            "Tread surface is indistinguishable from the coin bottom; "
            "capture the coin face-on with the lens at tread height."
        )
    # The major axis keeps the true diameter even when the coin leans in the groove.
    depth_mm = hidden_pixels * ONE_EURO_DIAMETER_MM / (2 * outline.semi_major)

    second_score = scored_candidates[1].score if len(scored_candidates) > 1 else 0.0
    if second_score:
        ring_confidence = min(1.0, (best_score - second_score) / (best_score * 0.25))
    else:
        ring_confidence = 1.0
    confidence = min(
        MAXIMUM_UNCALIBRATED_CONFIDENCE,
        0.7 * surface.agreement + 0.3 * ring_confidence,
    )
    return CoinDepthEstimate(
        depth_mm=round(depth_mm, 2),
        center_px=(round(outline.center_x), round(outline.center_y)),
        radius_px=round(outline.semi_major),
        surface_y_px=round(surface.y_at(outline.center_x)),
        confidence=round(confidence, 3),
        surface_slope=round(surface.slope, 4),
        axis_ratio=round(axis_ratio, 3),
    )


def annotate_coin_estimate(
    image_bgr: np.ndarray, estimate: CoinDepthEstimate
) -> np.ndarray:
    """Draw the inferred coin and tread surface for visual verification."""
    annotated = image_bgr.copy()
    center = estimate.center_px
    semi_minor = max(1, round(estimate.radius_px * estimate.axis_ratio))
    # The major axis is drawn along the surface line, as for a coin leaning in the groove.
    angle_deg = math.degrees(math.atan(estimate.surface_slope))
    cv2.ellipse(
        annotated, center, (estimate.radius_px, semi_minor), angle_deg, 0, 360, (0, 255, 0), 3
    )
    cv2.circle(annotated, center, 4, (255, 0, 0), -1)
    half_span = estimate.radius_px
    cv2.line(
        annotated,
        (center[0] - half_span, round(estimate.surface_y_px - estimate.surface_slope * half_span)),
        (center[0] + half_span, round(estimate.surface_y_px + estimate.surface_slope * half_span)),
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
