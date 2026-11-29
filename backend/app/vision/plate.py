"""Local plate OCR: OpenCV DNN text detection (PP-OCRv3) + recognition (CRNN), in memory.

Privacy (SEC-02/03): the photo is decoded from bytes and never written to disk nor sent to any
external service. Only the two public model files are read from disk (backend/models, downloaded
with `python -m scripts.download_plate_models`). Without them the endpoint keeps answering as a
simulation (`mock: true`, `plate: null`) and the UI asks for the plate to be typed.
"""

from __future__ import annotations

import os
import re
from functools import lru_cache
from itertools import combinations
from pathlib import Path

import cv2
import numpy as np

from ..contracts import PlateAnalysisResponse

MODELS_DIR = Path(os.environ.get("RODI_PLATE_MODELS_DIR", Path(__file__).resolve().parents[2] / "models"))
DETECTOR_FILE = "text_detection_en_ppocrv3_2023may.onnx"
RECOGNIZER_FILE = "text_recognition_CRNN_EN_2021sep.onnx"

_CHARSET = "0123456789abcdefghijklmnopqrstuvwxyz"
_LETTERS = "BCDFGHJKLMNPRSTVWXYZ"
_SPANISH = re.compile(rf"\d{{4}}[{_LETTERS}]{{3}}")
# Typical OCR confusions, applied only where the Spanish format expects the other kind.
_TO_DIGIT = {"O": "0", "Q": "0", "D": "0", "U": "0", "I": "1", "L": "1", "T": "1", "Z": "2", "S": "5", "B": "8", "G": "6", "A": "4"}
_TO_LETTER = {"0": "D", "8": "B", "5": "S", "2": "Z", "6": "G", "1": "T", "4": "L"}
_MAX_SIDE = 1280
_CRNN_SIZE = (100, 32)
_MARGINS = ((0.0, 0.0), (0.08, 0.1))


class _Models:
    def __init__(self, directory: Path) -> None:
        self.detector = cv2.dnn_TextDetectionModel_DB(cv2.dnn.readNet(str(directory / DETECTOR_FILE)))
        self.detector.setBinaryThreshold(0.3)
        self.detector.setPolygonThreshold(0.5)
        self.detector.setUnclipRatio(2.0)
        self.detector.setMaxCandidates(200)
        self.detector.setInputMean((123.675, 116.28, 103.53))
        self.detector.setInputScale(1.0 / 255.0 / np.array([0.229, 0.224, 0.225]))
        self.recognizer = cv2.dnn.readNet(str(directory / RECOGNIZER_FILE))


@lru_cache(maxsize=1)
def _load_models(directory: str) -> _Models | None:
    path = Path(directory)
    if not (path / DETECTOR_FILE).is_file() or not (path / RECOGNIZER_FILE).is_file():
        return None
    try:
        return _Models(path)
    except cv2.error:
        return None


def models_available() -> bool:
    return _load_models(str(MODELS_DIR)) is not None


def recognize_plate(image: bytes) -> PlateAnalysisResponse:
    """Read a current Spanish plate (1234BCD) from the photo bytes."""
    models = _load_models(str(MODELS_DIR))
    if models is None:
        return PlateAnalysisResponse(plate=None, confidence=0.0, mock=True)
    if not image:
        return PlateAnalysisResponse(plate=None, confidence=0.0, mock=False)
    picture = cv2.imdecode(np.frombuffer(image, np.uint8), cv2.IMREAD_COLOR)
    if picture is None:
        return PlateAnalysisResponse(plate=None, confidence=0.0, mock=False)
    plate, confidence = read_plate(picture, models)
    return PlateAnalysisResponse(plate=plate, confidence=round(confidence, 3), mock=False)


def read_plate(picture: np.ndarray, models: _Models) -> tuple[str | None, float]:
    """Best Spanish-format candidate over the detected text lines, or (None, 0)."""
    scale = min(1.0, _MAX_SIDE / max(picture.shape[:2]))
    if scale < 1.0:
        picture = cv2.resize(picture, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    height, width = picture.shape[:2]
    size = (max(32, round(width / 32) * 32), max(32, round(height / 32) * 32))
    models.detector.setInputSize(size)
    boxes, _ = models.detector.detect(picture)
    gray = cv2.cvtColor(picture, cv2.COLOR_BGR2GRAY)

    words: list[tuple[np.ndarray, str, np.ndarray]] = []
    candidates: list[tuple[str, np.ndarray]] = []
    for box in boxes:
        quad = _order(np.asarray(box, np.float32))
        # Two crops: the detector's box as is, and a slightly larger one (boxes sometimes clip a
        # character). The best-scoring reading wins.
        for margin in _MARGINS:
            crop = _rectify(gray, quad, margin)
            text, probs = _recognize(crop, models.recognizer)
            if text:
                words.append((quad, text, probs)) if margin == _MARGINS[0] else candidates.append((text, probs))
            # A whole plate line squeezed into the 100×32 recogniser loses characters: read it
            # again split at the widest gap («1234 | BCD»), each half with its own aspect ratio.
            halves = _split_at_gap(crop)
            if halves:
                read = [_recognize(half, models.recognizer) for half in halves]
                candidates.append(("".join(t for t, _ in read), np.concatenate([p for _, p in read])))

    candidates.extend(_groups(words))
    readings = [found for text, probs in candidates if (found := _spanish(text, probs))]
    if not readings:
        return None, 0.0
    plate, confidence = max(readings, key=lambda reading: reading[1])
    # The crops disagree on a plausible alternative: keep the reading but below the UI's 0.8
    # threshold, so the worker is asked to check it.
    if any(other != plate and score >= 0.5 * confidence for other, score in readings):
        confidence = min(confidence * 0.75, 0.79)
    return plate, confidence


def _order(quad: np.ndarray) -> np.ndarray:
    """Corners as top-left, top-right, bottom-right, bottom-left."""
    center = quad.mean(axis=0)
    angles = np.arctan2(quad[:, 1] - center[1], quad[:, 0] - center[0])
    quad = quad[np.argsort(angles)]  # starts at top-left for near-horizontal boxes
    start = int(np.argmin(quad.sum(axis=1)))
    return np.roll(quad, -start, axis=0)


def _rectify(gray: np.ndarray, quad: np.ndarray, margin: tuple[float, float] = (0.0, 0.0), height: int = 48) -> np.ndarray:
    """Straightened crop of the text box keeping its aspect ratio, optionally with a margin
    (fractions of the line height, horizontal and vertical)."""
    across = (quad[1] - quad[0] + quad[2] - quad[3]) / 2
    down = (quad[3] - quad[0] + quad[2] - quad[1]) / 2
    margin_x = across / (np.linalg.norm(across) + 1e-6) * margin[0] * np.linalg.norm(down)
    margin_y = down * margin[1]
    quad = np.float32([quad[0] - margin_x - margin_y, quad[1] + margin_x - margin_y, quad[2] + margin_x + margin_y, quad[3] - margin_x + margin_y])
    width_px = max(np.linalg.norm(quad[1] - quad[0]), np.linalg.norm(quad[2] - quad[3]))
    height_px = max(np.linalg.norm(quad[3] - quad[0]), np.linalg.norm(quad[2] - quad[1]), 1.0)
    width = int(np.clip(round(height * width_px / height_px), 8, 20 * height))
    target = np.float32([[0, 0], [width - 1, 0], [width - 1, height - 1], [0, height - 1]])
    return cv2.warpPerspective(gray, cv2.getPerspectiveTransform(quad, target), (width, height), flags=cv2.INTER_CUBIC)


def _split_at_gap(crop: np.ndarray) -> tuple[np.ndarray, np.ndarray] | None:
    """Left and right parts around the widest ink-free column run in the middle of a long line."""
    height, width = crop.shape
    if width < 3 * height:
        return None
    _, ink = cv2.threshold(crop, 0, 1, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    if ink.mean() > 0.5:  # light text on a dark background
        ink = 1 - ink
    band = ink[height // 6 : height - height // 6]
    empty = band.sum(axis=0) <= max(1, 0.04 * band.shape[0])
    lo, hi = int(0.3 * width), int(0.75 * width)
    best, run_start = (0, 0), None
    for x in range(lo, hi + 1):
        if x < hi and empty[x]:
            run_start = x if run_start is None else run_start
        elif run_start is not None:
            best = max(best, (x - run_start, run_start))
            run_start = None
    gap, at = best
    if gap < max(2, width // 60):
        return None
    cut = at + gap // 2
    return crop[:, :cut], crop[:, cut:]


def _recognize(crop: np.ndarray, net: cv2.dnn.Net) -> tuple[str, np.ndarray]:
    w, h = _CRNN_SIZE
    # Short words are padded (not stretched) to the recogniser's 100×32 ratio.
    target_width = round(crop.shape[0] * w / h)
    if crop.shape[1] < target_width:
        pad = target_width - crop.shape[1]
        border = int(np.median(np.concatenate([crop[:, 0], crop[:, -1]])))
        crop = cv2.copyMakeBorder(crop, 0, 0, pad // 2, pad - pad // 2, cv2.BORDER_CONSTANT, value=border)
    net.setInput(cv2.dnn.blobFromImage(crop, scalefactor=1 / 127.5, size=(w, h), mean=127.5))
    logits = net.forward()[:, 0, :]  # (timesteps, 37); index 0 is the CTC blank
    probs = np.exp(logits - logits.max(axis=1, keepdims=True))
    probs /= probs.sum(axis=1, keepdims=True)
    best = probs.argmax(axis=1)
    chars, confidences, previous = [], [], 0
    for step, index in enumerate(best):
        if index != 0 and index != previous:
            chars.append(_CHARSET[index - 1].upper())
            confidences.append(probs[step, index])
        previous = index
    return "".join(chars), np.asarray(confidences, np.float32)


def _groups(words: list[tuple[np.ndarray, str, np.ndarray]]):
    """Each word, and 2–3 words on the same line read left to right («1234» + «BCD»), skipping noise boxes."""
    for _, text, probs in words:
        yield text, probs
    ordered = sorted(words, key=lambda word: word[0][:, 0].min())
    for count in (2, 3):
        for group in combinations(ordered, count):
            heights = [np.ptp(word[0][:, 1]) for word in group]
            centers = [word[0][:, 1].mean() for word in group]
            if max(centers) - min(centers) < 0.6 * min(heights):
                yield "".join(word[1] for word in group), np.concatenate([word[2] for word in group])


def _spanish(text: str, probs: np.ndarray) -> tuple[str, float] | None:
    """First 7-character window that is (or becomes, with confusion fixes) 1234BCD."""
    best: tuple[str, float] | None = None
    for start in range(len(text) - 6):
        window = text[start : start + 7]
        fixed, changes = [], 0
        for position, char in enumerate(window):
            wanted_digit = position < 4
            if wanted_digit and not char.isdigit():
                char, changes = _TO_DIGIT.get(char, char), changes + 1
            elif not wanted_digit and char not in _LETTERS:
                char, changes = _TO_LETTER.get(char, char), changes + 1
            fixed.append(char)
        plate = "".join(fixed)
        if not _SPANISH.fullmatch(plate):
            continue
        confidence = float(probs[start : start + 7].mean()) if len(probs) >= start + 7 else 0.5
        confidence *= 0.85**changes
        # Extra characters around the window (the «E» of the EU strip is expected) lower the confidence a bit.
        extra = len(text) - 7 - (1 if text[:1] == "E" and start == 1 else 0)
        confidence *= 0.95 ** max(0, extra)
        if best is None or confidence > best[1]:
            best = (plate, min(confidence, 0.99))
    return best


__all__ = ["models_available", "read_plate", "recognize_plate"]
