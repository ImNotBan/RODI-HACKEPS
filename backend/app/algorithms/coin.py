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
# Keep enough unoccluded pixels for stable ring/disc colour statistics after fingers
# have been removed from the sample masks.
MINIMUM_UNOCCLUDED_COLOR_FRACTION = 0.25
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
MINIMUM_ELLIPSE_ANGULAR_COVERAGE = 0.3
# Below this share of the outline visible, a circle is fitted instead of an ellipse.
ELLIPSE_FIT_MINIMUM_COVERAGE = 0.65
# Hidden-side detection: the rim is sampled every few degrees; where the rubber or a
# finger hides the coin, its outline has no edge.
RIM_SAMPLE_STEP_DEGREES = 2
RIM_EDGE_THRESHOLD = 40.0
MINIMUM_RIM_SUPPORT = 0.45
MINIMUM_OCCLUDED_ARC_DEGREES = 16
# One-euro ring outer/inner diameter ratio is about 23.25 / 16.25.
CONCENTRIC_RATIO_RANGE = (1.3, 1.6)
# A fallback surface measured on the coin itself is trusted a little less.
CHORD_SURFACE_AGREEMENT_FACTOR = 0.8
# Share of the "hidden" coin area that must look like rubber. Real photos: correct
# measurements 0.47-0.78; lines across a visible coin face 0.02-0.08.
MINIMUM_HIDDEN_RUBBER_FRACTION = 0.3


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
    # Counter-clockwise rotation (degrees, OpenCV convention) applied to the photo so the
    # rubber hides the coin from below. The geometry fields above are in that rotated
    # frame; annotate_coin_estimate applies the same rotation.
    rotation_deg: float = 0.0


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
    minimum_occlusion = max(4, round(radius * 0.03))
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
            y_at_coin = intercept + slope * center_x
            # Deep foreground grooves can be stronger than the tread edge that
            # actually hides the coin. A line below the complete Hough circle can
            # never produce a valid depth, so do not let it win the surface score.
            if not (
                center_y <= y_at_coin <= center_y + radius - minimum_occlusion
            ):
                continue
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
    excluded: np.ndarray | None = None,
) -> _CoinOutline | None:
    """Refine the Hough circle into an ellipse using the visible outline edges.

    A coin leaning inside the groove appears squashed perpendicular to the tread; the
    major axis still spans the true diameter, so it sets the millimetre scale. Edge
    points on the excluded mask (fingers holding the coin) are ignored. Returns None
    when the visible outline does not support a fit near the detected coin: an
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
    if excluded is not None:
        visible &= ~excluded[ys.astype(int), xs.astype(int)]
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
    coverage = len(occupied) / 64
    if coverage < MINIMUM_ELLIPSE_ANGULAR_COVERAGE:
        return None

    looks_round = min(semi_w, semi_h) / max(semi_w, semi_h, 1e-6) >= MINIMUM_AXIS_RATIO
    if coverage < ELLIPSE_FIT_MINIMUM_COVERAGE and looks_round:
        # Fingers above and rubber below leave only part of the outline. An ellipse then
        # has too much freedom (it can flatten and lift the coin bottom); a circle is
        # still well constrained by a partial arc.
        circle = _fit_circle(
            xs,
            ys,
            np.abs(np.hypot(xs - center_x, ys - center_y) - radius) <= radius * 0.25,
            inlier_tolerance,
        )
        if circle is None:
            return None
        cx, cy, fitted_radius = circle
        if not (
            math.hypot(cx - center_x, cy - center_y) <= radius * 0.35
            and radius * 0.8 <= fitted_radius <= radius * 1.4
        ):
            return None
        return _CoinOutline(
            center_x=cx,
            center_y=cy,
            semi_major=fitted_radius,
            semi_minor=fitted_radius,
            major_angle=0.0,
        )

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


def _fit_circle(
    xs: np.ndarray, ys: np.ndarray, selected: np.ndarray, tolerance: float
) -> tuple[float, float, float] | None:
    """Least-squares circle through edge points, refitted on its inliers."""
    fit: tuple[float, float, float] | None = None
    for _ in range(4):
        if int(np.count_nonzero(selected)) < MINIMUM_ELLIPSE_POINTS:
            return fit
        px, py = xs[selected], ys[selected]
        # x^2 + y^2 + D x + E y + F = 0
        design = np.column_stack([px, py, np.ones_like(px)])
        target = -(px**2 + py**2)
        (d, e, f), *_ = np.linalg.lstsq(design, target, rcond=None)
        cx, cy = -d / 2, -e / 2
        squared = cx**2 + cy**2 - f
        if squared <= 0:
            return fit
        fit = (float(cx), float(cy), float(math.sqrt(squared)))
        next_selected = np.abs(np.hypot(xs - fit[0], ys - fit[1]) - fit[2]) <= tolerance
        if np.array_equal(next_selected, selected):
            break
        selected = next_selected
    return fit


def _hidden_part_looks_like_rubber(
    image_bgr: np.ndarray, outline: _CoinOutline, surface: _SurfaceLine
) -> bool:
    """Check that the part of the coin below the tread line is covered by rubber.

    Pixels inside the coin outline below the line are compared with two references: the
    visible coin above the line and the rubber beside the coin below the line. When most
    of them still look like coin, the line is not the tread edge. Returns True when there
    are too few pixels to judge, so a thin but real occlusion is not rejected.
    """
    height, width = image_bgr.shape[:2]
    radius = outline.semi_major
    x0, x1 = max(0, int(outline.center_x - 1.45 * radius)), min(width, int(outline.center_x + 1.45 * radius) + 1)
    y0, y1 = max(0, int(outline.center_y - 1.45 * radius)), min(height, int(outline.center_y + 1.45 * radius) + 1)
    if x1 <= x0 or y1 <= y0:
        return True
    lab = cv2.cvtColor(cv2.GaussianBlur(image_bgr[y0:y1, x0:x1], (5, 5), 1.2), cv2.COLOR_BGR2LAB).astype(np.float32)
    ys, xs = np.mgrid[y0:y1, x0:x1]
    distance = np.hypot(xs - outline.center_x, ys - outline.center_y)
    below = (ys - surface.y_at(xs)) / math.sqrt(1 + surface.slope**2)
    margin = max(3.0, radius * 0.01)
    visible_coin = (distance < 0.9 * radius) & (below < -margin)
    hidden_coin = (distance < 0.97 * radius) & (below > margin)
    rubber = (distance > 1.05 * radius) & (distance < 1.4 * radius) & (below > margin)
    if hidden_coin.sum() < 20 or rubber.sum() < 50 or visible_coin.sum() < 50:
        return True
    coin_colour = lab[visible_coin].mean(axis=0)
    rubber_colour = lab[rubber].mean(axis=0)
    hidden = lab[hidden_coin]
    rubber_like = np.linalg.norm(hidden - rubber_colour, axis=1) < np.linalg.norm(hidden - coin_colour, axis=1)
    return float(rubber_like.mean()) >= MINIMUM_HIDDEN_RUBBER_FRACTION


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


def _radial_gradients(gray: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    blurred = cv2.GaussianBlur(gray, (5, 5), 1.5)
    return (
        cv2.Sobel(blurred, cv2.CV_32F, 1, 0, ksize=3),
        cv2.Sobel(blurred, cv2.CV_32F, 0, 1, ksize=3),
    )


def _rim_angles() -> np.ndarray:
    return np.deg2rad(np.arange(0, 360, RIM_SAMPLE_STEP_DEGREES))


def _rim_profile(
    gradient_x: np.ndarray,
    gradient_y: np.ndarray,
    center_x: float,
    center_y: float,
    radius: float,
    *,
    reach_ratio: float = 0.04,
) -> np.ndarray:
    """Strongest radial edge around the coin outline, one value per sampled angle.

    Angles follow image coordinates: 0 points right and 90 points down. A wider reach
    follows a leaning coin (an ellipse) around the Hough circle; a narrow one locates the
    ends of the hidden arc precisely.
    """
    height, width = gradient_x.shape
    angles = _rim_angles()
    reach = max(2, round(radius * reach_ratio))
    radii = radius + np.arange(-reach, reach + 1)[:, None]
    xs = np.round(center_x + radii * np.cos(angles)).astype(int)
    ys = np.round(center_y + radii * np.sin(angles)).astype(int)
    inside = (xs >= 0) & (xs < width) & (ys >= 0) & (ys < height)
    xs = np.clip(xs, 0, width - 1)
    ys = np.clip(ys, 0, height - 1)
    radial = np.abs(gradient_x[ys, xs] * np.cos(angles) + gradient_y[ys, xs] * np.sin(angles))
    radial[~inside] = 0
    return radial.max(axis=0)


def _hidden_arcs(profile: np.ndarray) -> list[tuple[int, int]]:
    """Arcs of the outline without an edge, as (first sample, sample count)."""
    hidden = profile < RIM_EDGE_THRESHOLD
    if hidden.all() or not hidden.any():
        return []
    count = len(hidden)
    # Start at a visible sample so no hidden arc wraps around the array end.
    offset = int(np.argmax(~hidden))
    rolled = np.roll(hidden, -offset)
    runs: list[list[int]] = []
    index = 0
    while index < count:
        if rolled[index]:
            end = index
            while end < count and rolled[end]:
                end += 1
            # Short visible gaps inside a hidden arc are noise (texture, a dent).
            if runs and index - (runs[-1][0] + runs[-1][1]) <= 3:
                runs[-1][1] = end - runs[-1][0]
            else:
                runs.append([index, end - index])
            index = end
        else:
            index += 1
    minimum = MINIMUM_OCCLUDED_ARC_DEGREES // RIM_SAMPLE_STEP_DEGREES
    return [((start + offset) % count, length) for start, length in runs if length >= minimum]


def _arc_looks_like_skin(
    hsv: np.ndarray, center_x: float, center_y: float, radius: float, start: int, length: int
) -> bool:
    """A finger holding the coin hides its rim too; tell it apart from rubber by colour."""
    height, width = hsv.shape[:2]
    angles = np.deg2rad((start + np.arange(length)) * RIM_SAMPLE_STEP_DEGREES)
    pixels = []
    for factor in (0.85, 1.12):
        xs = np.round(center_x + radius * factor * np.cos(angles)).astype(int)
        ys = np.round(center_y + radius * factor * np.sin(angles)).astype(int)
        keep = (xs >= 0) & (xs < width) & (ys >= 0) & (ys < height)
        pixels.append(hsv[ys[keep], xs[keep]])
    samples = np.concatenate(pixels)
    if len(samples) == 0:
        return False
    return float(np.mean(_is_skin(samples[:, 0], samples[:, 1], samples[:, 2]))) > 0.5


def _is_skin(hue: np.ndarray, saturation: np.ndarray, value: np.ndarray) -> np.ndarray:
    """Reddish, saturated pixels: fingers. OpenCV hue 0-180.

    Measured on real photos: skin hue 0-6, the coin's gold ring 18-24, rubber 38-51.
    """
    return ((hue <= 12) | (hue >= 165)) & (saturation >= 60) & (value >= 50)


def _skin_mask(image_bgr: np.ndarray, grow_px: int) -> np.ndarray:
    """Pixels on or next to a finger, so its outline is not mistaken for the coin's."""
    hsv = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2HSV)
    mask = _is_skin(hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]).astype(np.uint8)
    if grow_px > 0:
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * grow_px + 1, 2 * grow_px + 1))
        mask = cv2.dilate(mask, kernel)
    return mask.astype(bool)


def _occlusion_direction(image_bgr: np.ndarray, *, near: float | None = None) -> float | None:
    """Screen direction (degrees, 90 = down) in which the rubber hides the coin.

    Returns None when no coin outline with a hidden, non-skin arc is found; the caller
    then assumes the usual case of the rubber below the coin. With near, only hidden
    arcs within 60 degrees of that direction are considered.
    """
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    scale = min(gray.shape)
    circles = cv2.HoughCircles(
        cv2.GaussianBlur(gray, (9, 9), 2),
        cv2.HOUGH_GRADIENT,
        dp=1.2,
        minDist=max(1, scale // 8),
        param1=100,
        param2=30,
        minRadius=max(12, scale // 20),
        maxRadius=max(13, int(scale * 0.45)),
    )
    if circles is None:
        return None
    gradient_x, gradient_y = _radial_gradients(gray)
    best: tuple[float, np.ndarray, tuple[int, int, int]] | None = None
    for center_x, center_y, radius in np.round(circles[0][:8]).astype(int):
        # Wide reach: stays on the outline of a leaning coin, but stops short of the
        # silver centre at 0.7 of the radius.
        profile = _rim_profile(gradient_x, gradient_y, center_x, center_y, radius, reach_ratio=0.12)
        support = float(np.mean(profile >= RIM_EDGE_THRESHOLD))
        if support < MINIMUM_RIM_SUPPORT:
            continue
        # The coin is the largest well-outlined circle; this skips its inner disc.
        score = support * radius
        if best is None or score > best[0]:
            best = (score, profile, (int(center_x), int(center_y), int(radius)))
    if best is None:
        return None
    _, profile, (center_x, center_y, radius) = best
    hsv = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2HSV)
    arcs = [
        (start, length)
        for start, length in _hidden_arcs(profile)
        if not _arc_looks_like_skin(hsv, center_x, center_y, radius, start, length)
    ]
    if near is not None:
        # Refinement: only the hidden arc close to the expected side counts.
        arcs = [
            (start, length)
            for start, length in arcs
            if abs(_angle_difference((start + length / 2) * RIM_SAMPLE_STEP_DEGREES, near)) <= 60
        ]
    if not arcs:
        return None
    start, length = max(arcs, key=lambda arc: arc[1])
    return ((start + length / 2) * RIM_SAMPLE_STEP_DEGREES) % 360


def _rotate_image(image: np.ndarray, angle_deg: float) -> np.ndarray:
    """Rotate counter-clockwise about the centre, enlarging the canvas to keep every pixel."""
    height, width = image.shape[:2]
    center = (width / 2, height / 2)
    matrix = cv2.getRotationMatrix2D(center, angle_deg, 1.0)
    cos, sin = abs(matrix[0, 0]), abs(matrix[0, 1])
    new_width = round(height * sin + width * cos)
    new_height = round(height * cos + width * sin)
    matrix[0, 2] += new_width / 2 - center[0]
    matrix[1, 2] += new_height / 2 - center[1]
    return cv2.warpAffine(
        image, matrix, (new_width, new_height), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE
    )


def _surface_from_coin_chord(
    gray: np.ndarray, *, center_x: int, center_y: int, radius: int
) -> _SurfaceLine:
    """Measure the tread edge where it crosses the coin, without looking beside it.

    Used when the rubber beside the coin is hidden (fingers holding the coin) or noisy.
    The hidden arc at the bottom of the outline gives a first chord; the straight edge
    between coin and rubber near that chord is then fitted with least squares.
    """
    gradient_x, gradient_y = _radial_gradients(gray)
    profile = _rim_profile(gradient_x, gradient_y, center_x, center_y, radius)
    bottom = 90 // RIM_SAMPLE_STEP_DEGREES
    count = len(profile)
    bottom_arcs = [
        (start, length)
        for start, length in _hidden_arcs(profile)
        if (bottom - start) % count < length
    ]
    if not bottom_arcs:
        raise CoinNotDetectedError("Tread surface edge is not visible on both sides of the coin.")
    _, length = max(bottom_arcs, key=lambda arc: arc[1])
    half_angle = math.radians(length * RIM_SAMPLE_STEP_DEGREES / 2)
    prior_y = center_y + radius * math.cos(half_angle)
    half_chord = radius * math.sin(half_angle)

    height, width = gray.shape
    vertical = np.abs(gradient_y)
    band = max(4, round(radius * 0.06))
    y_start = max(0, round(prior_y - band))
    y_end = min(height, round(prior_y + band) + 1)
    xs: list[float] = []
    ys: list[float] = []
    for x in range(max(0, round(center_x - 0.6 * half_chord)), min(width, round(center_x + 0.6 * half_chord) + 1)):
        column = vertical[y_start:y_end, x]
        if column.size < 3:
            continue
        index = int(np.argmax(column))
        if column[index] < MINIMUM_SURFACE_EDGE_STRENGTH:
            continue
        xs.append(float(x))
        ys.append(y_start + _subpixel_peak(column, index))
    if len(xs) < 8:
        raise CoinNotDetectedError("Tread surface edge is not visible on both sides of the coin.")

    points_x, points_y = np.asarray(xs), np.asarray(ys)
    keep = np.ones(len(points_x), dtype=bool)
    for _ in range(2):
        slope, intercept = np.polyfit(points_x[keep], points_y[keep], 1)
        residuals = points_y - (intercept + slope * points_x)
        keep = np.abs(residuals) <= 2.5
        if keep.sum() < 8:
            raise CoinNotDetectedError("Tread surface edge is not visible on both sides of the coin.")
    slope, intercept = (float(value) for value in np.polyfit(points_x[keep], points_y[keep], 1))
    if abs(slope) > math.tan(math.radians(MAXIMUM_ROLL_DEGREES)):
        raise CoinNotDetectedError("Tread surface is too slanted; hold the phone level with the tread.")
    residuals = points_y[keep] - (intercept + slope * points_x[keep])
    rms = float(np.sqrt(np.mean(residuals**2)))
    agreement = (
        CHORD_SURFACE_AGREEMENT_FACTOR
        * float(keep.mean())
        * max(0.0, 1.0 - rms / max(1.5, radius * 0.03))
    )
    return _SurfaceLine(
        center_x=float(center_x),
        y_at_center=intercept + slope * center_x,
        slope=slope,
        agreement=agreement,
    )


def _angle_difference(first: float, second: float) -> float:
    return (first - second + 180) % 360 - 180


def estimate_coin_depth(image_bgr: np.ndarray) -> CoinDepthEstimate:
    """Estimate tread depth from a photo of a one-euro coin inserted in a groove.

    The coin must be face-on and inserted into the groove, with the rubber hiding part
    of it. The rubber may hide it from any side (phones are often held so the tread is
    beside the coin): the photo is rotated so the hidden part is at the bottom before
    measuring.
    """
    if not isinstance(image_bgr, np.ndarray) or image_bgr.ndim != 3 or image_bgr.shape[2] != 3:
        raise TypeError("image_bgr must be a BGR image with shape (height, width, 3)")
    if image_bgr.size == 0:
        raise ValueError("image_bgr cannot be empty")

    direction = _occlusion_direction(image_bgr)
    if direction is None or abs(_angle_difference(direction, 90)) <= MAXIMUM_ROLL_DEGREES:
        return _estimate_upright(image_bgr)
    rotation = direction - 90
    # The first estimate can be off when reflections or fingers break the hidden arc;
    # look again in the rotated photo and correct until the hidden part is at the bottom.
    for _ in range(2):
        refined = _occlusion_direction(_rotate_image(image_bgr, rotation), near=90.0)
        if refined is None or abs(_angle_difference(refined, 90)) <= 4:
            break
        rotation += _angle_difference(refined, 90)
    try:
        return _estimate_upright(_rotate_image(image_bgr, rotation), rotation_deg=rotation)
    except CoinNotDetectedError as rotated_error:
        try:
            return _estimate_upright(image_bgr)
        except CoinNotDetectedError as upright_error:
            # A tilted coin is a definite diagnosis; otherwise report the attempt that
            # followed the hidden side.
            if "tilted" in str(upright_error):
                raise upright_error from None
            raise rotated_error from None


def _estimate_upright(image_bgr: np.ndarray, *, rotation_deg: float = 0.0) -> CoinDepthEstimate:
    """Measure a photo in which the rubber hides the bottom of the coin."""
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
    skin = _is_skin(hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2])
    y_grid, x_grid = np.ogrid[:height, :width]
    rim_gradient_x, rim_gradient_y = _radial_gradients(gray)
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
            # A rotated phone photo softens the Canny outline; accept the circle when
            # the radial edge is still present around most of it.
            rim = _rim_profile(rim_gradient_x, rim_gradient_y, center_x, center_y, radius)
            if float(np.mean(rim >= RIM_EDGE_THRESHOLD)) < MINIMUM_RIM_SUPPORT:
                continue

        squared_distance = (x_grid - center_x) ** 2 + (y_grid - center_y) ** 2
        visible_half = y_grid <= center_y
        full_annulus = (
            (squared_distance >= (radius * 0.70) ** 2)
            & (squared_distance <= (radius * 0.95) ** 2)
            & visible_half
        )
        full_inner_disc = (squared_distance <= (radius * 0.50) ** 2) & visible_half
        # A hand commonly covers part of the gold ring. Skin is already excluded from
        # the later outline fit; exclude it here too so it cannot make a bimetallic coin
        # look monochrome before the geometric checks get a chance to run.
        annulus = full_annulus & ~skin
        inner_disc = full_inner_disc & ~skin
        if (
            np.count_nonzero(annulus)
            < np.count_nonzero(full_annulus) * MINIMUM_UNOCCLUDED_COLOR_FRACTION
            or np.count_nonzero(inner_disc)
            < np.count_nonzero(full_inner_disc) * MINIMUM_UNOCCLUDED_COLOR_FRACTION
        ):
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

    # The silver centre of the coin is a circle too; prefer the full coin around it.
    for other_x, other_y, other_radius in candidates:
        ratio = other_radius / radius
        if not (CONCENTRIC_RATIO_RANGE[0] <= ratio <= CONCENTRIC_RATIO_RANGE[1]):
            continue
        if np.hypot(other_x - center_x, other_y - center_y) > radius * 0.15:
            continue
        if (
            _upper_circumference_support(
                edges, center_x=int(other_x), center_y=int(other_y), radius=int(other_radius)
            )
            >= MINIMUM_UPPER_CIRCUMFERENCE_SUPPORT
        ):
            center_x, center_y, radius = int(other_x), int(other_y), int(other_radius)
            break

    # Fingers holding the coin touch its outline; their edges must not shape the fit.
    fingers = _skin_mask(image_bgr, max(2, round(radius * 0.04)))

    def measure(surface: _SurfaceLine) -> tuple[float, _CoinOutline, float]:
        outline = _fit_coin_outline(
            edges,
            center_x=center_x,
            center_y=center_y,
            radius=radius,
            surface=surface,
            excluded=fingers,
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
        if not _hidden_part_looks_like_rubber(image_bgr, outline, surface):
            # The line crosses the coin face (a shadow, a crease, the wrong side): the part
            # "hidden" below it is still coin, so the photo does not show the tread there.
            raise CoinNotDetectedError(
                "Tread surface is indistinguishable from the coin bottom; "
                "capture the coin face-on with the lens at tread height."
            )
        # The major axis keeps the true diameter even when the coin leans in the groove.
        return hidden_pixels * ONE_EURO_DIAMETER_MM / (2 * outline.semi_major), outline, axis_ratio

    # The tread edge is looked for beside the coin first (more context, most precise).
    # When that fails or gives an impossible measurement, for example because a finger
    # beside the coin looks like the tread edge, it is measured across the coin itself.
    try:
        surface = _estimate_surface_line(gray, center_x=center_x, center_y=center_y, radius=radius)
        depth_mm, outline, axis_ratio = measure(surface)
    except CoinNotDetectedError as strip_error:
        if "tilted" in str(strip_error):
            raise
        try:
            surface = _surface_from_coin_chord(
                gray, center_x=center_x, center_y=center_y, radius=radius
            )
            depth_mm, outline, axis_ratio = measure(surface)
        except CoinNotDetectedError:
            raise strip_error from None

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
        rotation_deg=round(rotation_deg, 1),
    )


def annotate_coin_estimate(
    image_bgr: np.ndarray, estimate: CoinDepthEstimate
) -> np.ndarray:
    """Draw the inferred coin and tread surface for visual verification.

    The drawing is made on the photo rotated as it was measured (rubber at the bottom).
    """
    annotated = (
        _rotate_image(image_bgr, estimate.rotation_deg) if estimate.rotation_deg else image_bgr.copy()
    )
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
