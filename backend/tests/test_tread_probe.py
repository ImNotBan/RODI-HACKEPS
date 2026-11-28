import json

import cv2
import numpy as np
import pytest

from app.algorithms.probe import (
    PROBE_BAND_COUNT,
    PROBE_BAND_MM,
    PROBE_HUES,
    ProbeNotDetectedError,
    estimate_probe_depth,
)
from app.algorithms.tread import (
    UnresolvedTreadThresholdError,
    classify_tread_depth,
    measure_tread,
)
from scripts.measure_tread import main as measure_tread_cli


def synthetic_probe(first_visible_band: int, *, band_height: int = 16) -> np.ndarray:
    height = PROBE_BAND_COUNT * band_height
    image = np.zeros((height, 80, 3), dtype=np.uint8)
    for index in range(first_visible_band, PROBE_BAND_COUNT):
        hsv_colour = np.uint8([[[PROBE_HUES[index], 230, 240]]])
        bgr_colour = cv2.cvtColor(hsv_colour, cv2.COLOR_HSV2BGR)[0, 0].tolist()
        y_start = height - ((index + 1) * band_height)
        y_end = height - (index * band_height)
        image[y_start:y_end, 20:60] = bgr_colour
    return image


@pytest.mark.parametrize("first_visible", [0, 2, 5, 10])
def test_detects_first_visible_probe_band(first_visible: int) -> None:
    estimate = estimate_probe_depth(synthetic_probe(first_visible))

    assert estimate.first_visible_band == first_visible
    assert estimate.depth_mm == (first_visible + 0.5) * PROBE_BAND_MM
    assert estimate.resolution_mm == 0.5
    assert estimate.confidence == 1.0


def test_rejects_image_without_probe() -> None:
    with pytest.raises(ProbeNotDetectedError):
        estimate_probe_depth(np.zeros((200, 100, 3), dtype=np.uint8))


def test_rejects_probe_colours_in_wrong_spatial_order() -> None:
    image = synthetic_probe(5)
    image = cv2.flip(image, 0)

    with pytest.raises(ProbeNotDetectedError):
        estimate_probe_depth(image)


def test_builds_tread_result_from_three_zones() -> None:
    result = measure_tread(
        {
            "inner": synthetic_probe(3),
            "center": synthetic_probe(5),
            "outer": synthetic_probe(7),
        }
    )

    assert result.inner_mm == 1.75
    assert result.center_mm == 2.75
    assert result.outer_mm == 3.75
    assert result.minimum_mm == 1.75
    assert result.status == "replace"
    assert result.confidence == 1.0


def test_measure_cli_reads_three_images(tmp_path, monkeypatch, capsys) -> None:
    paths = []
    for zone, first_visible in (("inner", 5), ("center", 6), ("outer", 7)):
        path = tmp_path / f"{zone}.png"
        assert cv2.imwrite(str(path), synthetic_probe(first_visible))
        paths.append(path)

    monkeypatch.setattr(
        "sys.argv",
        [
            "measure_tread",
            "--inner",
            str(paths[0]),
            "--center",
            str(paths[1]),
            "--outer",
            str(paths[2]),
        ],
    )

    measure_tread_cli()

    result = json.loads(capsys.readouterr().out)
    assert result["inner_mm"] == 2.75
    assert result["minimum_mm"] == 2.75
    assert result["status"] == "replace"


def test_four_millimetre_boundary_remains_unresolved() -> None:
    with pytest.raises(UnresolvedTreadThresholdError):
        classify_tread_depth(4.0)
