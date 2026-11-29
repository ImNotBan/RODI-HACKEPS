import json

import cv2
import numpy as np
import pytest

from app.algorithms.coin import (
    CoinDepthEstimate,
    CoinNotDetectedError,
    _estimate_surface_line,
    depth_from_coin_geometry,
    estimate_coin_depth,
)
from app.algorithms.tread import (
    assemble_tread_result,
    classify_tread_depth,
    decode_image,
    measure_tread,
)
from scripts.measure_coin import main as measure_coin_cli
from scripts.measure_tread import main as measure_tread_cli


def synthetic_coin(*, depth_mm: float) -> np.ndarray:
    image = np.full((500, 500, 3), 25, dtype=np.uint8)
    center = (250, 210)
    radius = 120
    cv2.circle(image, center, radius, (30, 180, 220), -1)
    cv2.circle(image, center, 65, (190, 190, 190), -1)
    surface_y = round(center[1] + radius - depth_mm * (2 * radius) / 23.25)
    image[surface_y:, :] = 25
    cv2.line(image, (0, surface_y), (499, surface_y), (90, 90, 90), 3)
    return image


def synthetic_coin_with_tire_arc(*, depth_mm: float) -> np.ndarray:
    image = np.full((600, 600, 3), 25, dtype=np.uint8)
    cv2.circle(image, (300, 610), 190, (150, 150, 150), 15)
    center = (300, 210)
    radius = 75
    cv2.circle(image, center, radius, (30, 180, 220), -1)
    cv2.circle(image, center, 40, (190, 190, 190), -1)
    surface_y = round(center[1] + radius - depth_mm * (2 * radius) / 23.25)
    image[surface_y:330, 200:400] = 25
    cv2.line(image, (100, surface_y), (500, surface_y), (90, 90, 90), 3)
    return image


def synthetic_dark_coin_with_skin_distractor(*, depth_mm: float) -> np.ndarray:
    image = np.full((700, 700, 3), 25, dtype=np.uint8)
    cv2.circle(image, (105, 430), 110, (90, 140, 220), -1)

    center = (460, 230)
    radius = 85
    cv2.circle(image, center, radius, (20, 90, 120), -1)
    cv2.circle(image, center, 47, (75, 75, 75), -1)
    surface_y = round(center[1] + radius - depth_mm * (2 * radius) / 23.25)
    image[surface_y:360, 350:570] = 25
    cv2.line(image, (300, surface_y), (620, surface_y), (90, 90, 90), 3)
    return image


def synthetic_coin_touching_image_border(*, depth_mm: float) -> np.ndarray:
    image = np.full((500, 500, 3), 25, dtype=np.uint8)
    center = (250, 105)
    radius = 100
    cv2.circle(image, center, radius, (30, 180, 220), -1)
    cv2.circle(image, center, 55, (190, 190, 190), -1)
    surface_y = round(center[1] + radius - depth_mm * (2 * radius) / 23.25)
    image[surface_y:260, 120:380] = 25
    return image


def synthetic_coin_with_central_tire_highlight(*, depth_mm: float) -> np.ndarray:
    image = synthetic_coin(depth_mm=depth_mm)
    center_x = 250
    radius = 120
    surface_y = round(210 + radius - depth_mm * (2 * radius) / 23.25)
    cv2.rectangle(
        image,
        (center_x - round(radius * 0.3), surface_y + 12),
        (center_x + round(radius * 0.3), surface_y + 35),
        (210, 210, 210),
        -1,
    )
    return image


def synthetic_coin_with_stronger_edge_below_it(*, depth_mm: float) -> np.ndarray:
    """Readable coin plus a stronger foreground groove below the coin outline."""
    image = synthetic_coin(depth_mm=depth_mm)
    cv2.line(image, (0, 350), (499, 350), (230, 230, 230), 7)
    return image


def synthetic_coin_with_painted_ring_distractor(*, depth_mm: float) -> np.ndarray:
    image = np.full((700, 700, 3), 25, dtype=np.uint8)
    coin_center = (180, 250)
    coin_radius = 70
    cv2.circle(image, coin_center, coin_radius, (30, 180, 220), -1)
    cv2.circle(image, coin_center, 38, (190, 190, 190), -1)

    distractor_center = (480, 250)
    cv2.circle(image, distractor_center, 100, (0, 140, 255), -1)
    cv2.circle(image, distractor_center, 52, (170, 170, 170), -1)

    surface_y = round(
        coin_center[1]
        + coin_radius
        - depth_mm * (2 * coin_radius) / 23.25
    )
    image[surface_y:, :] = 25
    cv2.line(image, (0, surface_y), (699, surface_y), (90, 90, 90), 3)
    return image


def synthetic_washed_out_coin(*, depth_mm: float) -> np.ndarray:
    image = np.full((500, 500, 3), 25, dtype=np.uint8)
    center = (250, 210)
    radius = 90
    cv2.circle(image, center, radius, (180, 185, 190), -1)
    cv2.circle(image, center, 49, (190, 190, 190), -1)
    surface_y = round(center[1] + radius - depth_mm * (2 * radius) / 23.25)
    image[surface_y:, :] = 25
    cv2.line(image, (0, surface_y), (499, surface_y), (90, 90, 90), 3)
    return image


def test_converts_coin_geometry_to_millimetres() -> None:
    depth = depth_from_coin_geometry(center_y_px=210, radius_px=120, surface_y_px=290)

    assert depth == pytest.approx(3.875)


def test_rejects_empty_encoded_image() -> None:
    with pytest.raises(ValueError, match="cannot be empty"):
        decode_image(b"")


@pytest.mark.parametrize("depth_mm", [-1.0, float("nan")])
def test_rejects_invalid_depth_for_classification(depth_mm: float) -> None:
    with pytest.raises(ValueError, match="finite non-negative"):
        classify_tread_depth(depth_mm)


def test_rejects_incomplete_measurement_aggregation() -> None:
    with pytest.raises(ValueError, match="inner, center, outer"):
        assemble_tread_result({})


def test_aggregation_uses_the_lowest_zone_confidence() -> None:
    measurements = {
        "inner": CoinDepthEstimate(4.5, (10, 10), 5, 12, 0.8),
        "center": CoinDepthEstimate(3.5, (10, 10), 5, 12, 0.4),
        "outer": CoinDepthEstimate(2.5, (10, 10), 5, 12, 0.7),
    }

    result = assemble_tread_result(measurements)

    assert result.minimum_mm == 2.5
    assert result.confidence == 0.4


@pytest.mark.parametrize(
    ("depth_mm", "status"),
    [
        (1.59, "illegal"),
        (1.6, "replace"),
        (2.99, "replace"),
        (3.0, "plan"),
        (3.99, "plan"),
        (4.0, "ok"),
    ],
)
def test_classifies_coin_depth_with_the_traffic_light(
    depth_mm: float, status: str
) -> None:
    assert classify_tread_depth(depth_mm) == status


def test_builds_three_zone_tread_result_from_coin_photos() -> None:
    result = measure_tread(
        {
            "inner": synthetic_coin(depth_mm=4.5),
            "center": synthetic_coin(depth_mm=3.5),
            "outer": synthetic_coin(depth_mm=2.5),
        }
    )

    assert result.inner_mm == pytest.approx(4.5, abs=0.6)
    assert result.center_mm == pytest.approx(3.5, abs=0.6)
    assert result.outer_mm == pytest.approx(2.5, abs=0.6)
    assert result.minimum_mm == pytest.approx(2.5, abs=0.6)
    assert result.status == "replace"
    assert result.confidence <= 0.85


def test_tread_measurement_rejects_missing_zone_before_analysis() -> None:
    with pytest.raises(ValueError, match="Missing tread zones: outer"):
        measure_tread(
            {
                "inner": synthetic_coin(depth_mm=4.5),
                "center": synthetic_coin(depth_mm=3.5),
            }
        )


def test_estimates_depth_from_synthetic_coin() -> None:
    estimate = estimate_coin_depth(synthetic_coin(depth_mm=4.0))

    assert estimate.depth_mm == pytest.approx(4.0, abs=0.6)
    assert estimate.confidence >= 0.8


def test_prefers_coin_over_larger_tire_arc() -> None:
    estimate = estimate_coin_depth(synthetic_coin_with_tire_arc(depth_mm=4.0))

    assert estimate.radius_px < 100
    assert estimate.depth_mm == pytest.approx(4.0, abs=0.8)


def test_prefers_dark_coin_over_bright_skin_distractor() -> None:
    estimate = estimate_coin_depth(
        synthetic_dark_coin_with_skin_distractor(depth_mm=4.0)
    )

    assert estimate.center_px[0] > 350
    assert estimate.depth_mm == pytest.approx(4.0, abs=0.8)


def test_rejects_coin_candidate_touching_image_border() -> None:
    with pytest.raises(CoinNotDetectedError, match="coin ring"):
        estimate_coin_depth(synthetic_coin_touching_image_border(depth_mm=4.0))


def test_uses_adjacent_tread_edges_instead_of_central_highlight() -> None:
    estimate = estimate_coin_depth(
        synthetic_coin_with_central_tire_highlight(depth_mm=4.0)
    )

    assert estimate.depth_mm == pytest.approx(4.0, abs=0.6)


def test_ignores_a_stronger_tread_edge_below_the_coin() -> None:
    image = synthetic_coin_with_stronger_edge_below_it(depth_mm=4.0)
    surface = _estimate_surface_line(
        cv2.cvtColor(image, cv2.COLOR_BGR2GRAY),
        center_x=250,
        center_y=210,
        radius=120,
    )

    assert surface.y_at(250) < 210 + 120


def test_caps_confidence_until_camera_pose_is_validated() -> None:
    estimate = estimate_coin_depth(synthetic_coin(depth_mm=4.0))

    assert estimate.confidence <= 0.85


def test_rejects_colored_ring_without_a_circular_outline(monkeypatch) -> None:
    monkeypatch.setattr(
        cv2,
        "HoughCircles",
        lambda *args, **kwargs: np.array(
            [[[480.0, 250.0, 105.0], [180.0, 250.0, 70.0]]],
            dtype=np.float32,
        ),
    )

    estimate = estimate_coin_depth(
        synthetic_coin_with_painted_ring_distractor(depth_mm=4.0)
    )

    assert estimate.center_px == (180, 250)


def test_accepts_washed_out_coin_when_outline_is_clear(monkeypatch) -> None:
    monkeypatch.setattr(
        cv2,
        "HoughCircles",
        lambda *args, **kwargs: np.array(
            [[[250.0, 210.0, 90.0]]],
            dtype=np.float32,
        ),
    )

    estimate = estimate_coin_depth(synthetic_washed_out_coin(depth_mm=4.0))

    assert estimate.depth_mm == pytest.approx(4.0, abs=0.8)


def test_rejects_image_without_coin() -> None:
    with pytest.raises(CoinNotDetectedError):
        estimate_coin_depth(np.zeros((300, 300, 3), dtype=np.uint8))


def test_rejects_visible_coin_bottom_as_ambiguous_surface() -> None:
    with pytest.raises(CoinNotDetectedError, match="coin bottom|surface edge"):
        estimate_coin_depth(synthetic_coin(depth_mm=0.0))


def test_coin_cli_writes_visual_verification(tmp_path, monkeypatch, capsys) -> None:
    source = tmp_path / "coin.png"
    output = tmp_path / "coin-debug.png"
    assert cv2.imwrite(str(source), synthetic_coin(depth_mm=4.0))
    monkeypatch.setattr(
        "sys.argv",
        ["measure_coin", "--image", str(source), "--output", str(output)],
    )

    measure_coin_cli()

    result = json.loads(capsys.readouterr().out)
    assert result["depth_mm"] == pytest.approx(4.0, abs=0.6)
    assert output.is_file()


def test_tread_cli_returns_measurement_and_status(tmp_path, monkeypatch, capsys) -> None:
    sources = {
        "inner": tmp_path / "inner.png",
        "center": tmp_path / "center.png",
        "outer": tmp_path / "outer.png",
    }
    for zone, depth_mm in zip(sources, (4.5, 3.5, 2.2), strict=True):
        assert cv2.imwrite(str(sources[zone]), synthetic_coin(depth_mm=depth_mm))
    monkeypatch.setattr(
        "sys.argv",
        [
            "measure_tread",
            "--inner",
            str(sources["inner"]),
            "--center",
            str(sources["center"]),
            "--outer",
            str(sources["outer"]),
        ],
    )

    measure_tread_cli()

    result = json.loads(capsys.readouterr().out)
    assert result["inner_mm"] == pytest.approx(4.5, abs=0.6)
    assert result["center_mm"] == pytest.approx(3.5, abs=0.6)
    assert result["outer_mm"] == pytest.approx(2.2, abs=0.6)
    assert result["minimum_mm"] == pytest.approx(2.2, abs=0.6)
    assert result["status"] == "replace"


ONE_EURO_MM = 23.25
# Synthetic scene: background behind the tread, the coin, and the darker rubber that
# hides the bottom of the coin. The surface is a clean step with no stroke drawn over
# the coin, so the expected depth matches the image geometry exactly.
BACKGROUND = (70, 70, 70)
RUBBER = (20, 20, 20)
OUTER_RING = (30, 180, 220)
INNER_DISC = (190, 190, 190)


def synthetic_clean_coin(
    *, depth_mm: float, roll_deg: float = 0.0, axis_ratio: float = 1.0
) -> np.ndarray:
    """Coin in a groove, optionally with phone roll and with the coin leaning.

    - roll_deg rotates the tread surface line, as when the phone is not level.
    - axis_ratio < 1 squashes the coin perpendicular to the tread, as when it leans
      inside the groove; the axis along the tread keeps the true 23.25 mm diameter.

    The depth is the distance from the coin's lowest point to the surface line,
    measured perpendicular to that line, as a depth gauge would read it. The scene is
    rendered analytically with 4x4 supersampling, so edges sit exactly where the
    geometry puts them (OpenCV's anti-aliased fills shift them by about a pixel).
    """
    size = 600
    center = np.array([300.0, 250.0])
    semi_major = 120.0
    semi_minor = semi_major * axis_ratio
    theta = np.deg2rad(roll_deg)
    direction = np.array([np.cos(theta), np.sin(theta)])
    normal = np.array([-np.sin(theta), np.cos(theta)])
    hidden_px = depth_mm * (2 * semi_major) / ONE_EURO_MM
    # The minor axis lies along the normal, so the lowest point is semi_minor away.
    surface_point = center + (semi_minor - hidden_px) * normal

    samples = 4
    offsets = (np.arange(samples) + 0.5) / samples - 0.5
    coords = (np.arange(size, dtype=np.float64)[:, None] + offsets[None, :]).reshape(-1)
    grid_y, grid_x = np.meshgrid(coords, coords, indexing="ij")
    dx, dy = grid_x - center[0], grid_y - center[1]
    along = dx * direction[0] + dy * direction[1]
    across = dx * normal[0] + dy * normal[1]

    def inside(major: float, minor: float) -> np.ndarray:
        return (along / major) ** 2 + (across / minor) ** 2 <= 1

    below = (
        (grid_x - surface_point[0]) * normal[0] + (grid_y - surface_point[1]) * normal[1]
    ) > 0
    scene = np.empty(grid_x.shape + (3,), dtype=np.float64)
    scene[:] = BACKGROUND
    scene[inside(semi_major, semi_minor)] = OUTER_RING
    scene[inside(65.0, 65.0 * axis_ratio)] = INNER_DISC
    scene[below] = RUBBER
    image = scene.reshape(size, samples, size, samples, 3).mean(axis=(1, 3))
    return np.round(image).astype(np.uint8)


@pytest.mark.parametrize("depth_mm", [1.6, 3.0, 4.0, 8.0])
def test_measures_face_on_coin_within_a_quarter_millimetre(depth_mm: float) -> None:
    estimate = estimate_coin_depth(synthetic_clean_coin(depth_mm=depth_mm))

    assert estimate.depth_mm == pytest.approx(depth_mm, abs=0.1)


@pytest.mark.parametrize("roll_deg", [-8.0, -4.0, 4.0, 8.0])
@pytest.mark.parametrize("depth_mm", [2.0, 5.0])
def test_measures_depth_when_the_phone_is_rolled(roll_deg: float, depth_mm: float) -> None:
    estimate = estimate_coin_depth(synthetic_clean_coin(depth_mm=depth_mm, roll_deg=roll_deg))

    assert estimate.depth_mm == pytest.approx(depth_mm, abs=0.1)
    assert estimate.surface_slope == pytest.approx(np.tan(np.deg2rad(roll_deg)), abs=0.02)


@pytest.mark.parametrize("depth_mm", [2.0, 5.0])
def test_uses_horizontal_axis_as_scale_for_a_leaning_coin(depth_mm: float) -> None:
    estimate = estimate_coin_depth(synthetic_clean_coin(depth_mm=depth_mm, axis_ratio=0.9))

    assert estimate.depth_mm == pytest.approx(depth_mm, abs=0.1)
    assert estimate.axis_ratio == pytest.approx(0.9, abs=0.03)


def test_rejects_a_coin_that_is_strongly_tilted() -> None:
    with pytest.raises(CoinNotDetectedError, match="tilted"):
        estimate_coin_depth(synthetic_clean_coin(depth_mm=4.0, axis_ratio=0.7))


@pytest.mark.parametrize("roll_deg", [25.0, -40.0])
def test_measures_large_phone_rolls_by_rotating_the_photo(roll_deg: float) -> None:
    estimate = estimate_coin_depth(synthetic_clean_coin(depth_mm=4.0, roll_deg=roll_deg))

    assert estimate.depth_mm == pytest.approx(4.0, abs=0.15)
    assert estimate.rotation_deg != 0.0


def test_returns_the_readable_zones_and_why_the_others_failed() -> None:
    blank = np.zeros((300, 300, 3), dtype=np.uint8)

    result = measure_tread({"inner": blank, "center": synthetic_coin(depth_mm=3.5), "outer": blank})

    assert result.inner_mm is None and result.outer_mm is None
    assert result.center_mm == pytest.approx(3.5, abs=0.6)
    assert result.minimum_mm == result.center_mm
    assert list(result.failed_zones) == ["inner", "outer"]


def test_reports_every_failing_zone_when_none_can_be_read() -> None:
    blank = np.zeros((300, 300, 3), dtype=np.uint8)

    with pytest.raises(CoinNotDetectedError) as caught:
        measure_tread({"inner": blank, "center": blank, "outer": blank})

    assert list(caught.value.failures) == ["inner", "center", "outer"]
    assert str(caught.value).startswith("inner: ")


SKIN = (120, 150, 215)


def _rotate_scene(image: np.ndarray, angle_deg: float) -> np.ndarray:
    """Rotate a synthetic scene about its centre (positive = counter-clockwise on screen)."""
    height, width = image.shape[:2]
    matrix = cv2.getRotationMatrix2D((width / 2, height / 2), angle_deg, 1.0)
    return cv2.warpAffine(image, matrix, (width, height), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def synthetic_side_coin(*, depth_mm: float, rubber_side_deg: float, fingers: bool = False) -> np.ndarray:
    """Coin with the rubber hiding it on any side, as in a phone photo taken from the side.

    rubber_side_deg is the screen direction of the hidden part (0 = right, 90 = down,
    45 = down-right). With fingers, a skin-coloured blob holds the coin from the
    opposite side and hides part of its rim.
    """
    upright = synthetic_clean_coin(depth_mm=depth_mm)
    # The clean scene hides the coin at the bottom (90 degrees); rotate it into place.
    scene = _rotate_scene(upright, 90 - rubber_side_deg)
    if fingers:
        theta = np.deg2rad(rubber_side_deg + 180)
        centre = (300 + 150 * np.cos(theta), 250 + 150 * np.sin(theta))
        cv2.ellipse(
            scene,
            (round(centre[0]), round(centre[1])),
            (70, 45),
            float(np.rad2deg(theta)),
            0,
            360,
            SKIN,
            -1,
        )
    return scene


@pytest.mark.parametrize("rubber_side_deg", [0.0, 180.0, 45.0, -30.0])
@pytest.mark.parametrize("depth_mm", [2.0, 5.0])
def test_measures_with_the_rubber_on_any_side(rubber_side_deg: float, depth_mm: float) -> None:
    estimate = estimate_coin_depth(synthetic_side_coin(depth_mm=depth_mm, rubber_side_deg=rubber_side_deg))

    assert estimate.depth_mm == pytest.approx(depth_mm, abs=0.15)


@pytest.mark.parametrize("rubber_side_deg", [0.0, 45.0])
def test_ignores_fingers_holding_the_coin(rubber_side_deg: float) -> None:
    estimate = estimate_coin_depth(
        synthetic_side_coin(depth_mm=3.0, rubber_side_deg=rubber_side_deg, fingers=True)
    )

    assert estimate.depth_mm == pytest.approx(3.0, abs=0.15)


def test_ignores_a_finger_covering_part_of_the_bimetallic_ring() -> None:
    """Skin over the gold ring must not make a readable one-euro coin look monochrome."""
    scene = synthetic_side_coin(depth_mm=3.0, rubber_side_deg=0.0)
    cv2.ellipse(scene, (150, 250), (130, 75), 180, 0, 360, SKIN, -1)

    estimate = estimate_coin_depth(scene)

    assert estimate.depth_mm == pytest.approx(3.0, abs=0.15)


def test_rejects_a_coin_in_front_of_the_rubber() -> None:
    """The rubber edge beside the coin is not enough: it must actually hide part of it.

    Here the rubber reaches halfway up the coin on both sides but the coin stands in
    front of it, fully visible, as in photos where the tread is not the occluder.
    """
    scene = synthetic_clean_coin(depth_mm=0.0001)
    surface_y = round(250 + 120 * 0.55)
    ys, xs = np.mgrid[: scene.shape[0], : scene.shape[1]]
    outside_coin = np.hypot(xs - 300, ys - 250) > 121
    scene[(ys > surface_y) & outside_coin] = RUBBER

    with pytest.raises(CoinNotDetectedError):
        estimate_coin_depth(scene)
