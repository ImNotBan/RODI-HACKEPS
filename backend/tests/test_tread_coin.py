import json

import cv2
import numpy as np
import pytest

from app.algorithms.coin import (
    CoinDepthEstimate,
    CoinNotDetectedError,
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
    with pytest.raises(CoinNotDetectedError, match="coin bottom"):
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
