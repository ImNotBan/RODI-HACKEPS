"""Correction script for levels 1 and 2: read tire sidewalls and print one JSON per element.

Level 1 (transcribed text) never leaves the machine. Level 2 (photo) sends the image to
Gemini, so it only runs with --allow-gemini and GEMINI_API_KEY / GEMINI_MODEL configured.
Never use --allow-gemini with RODI material until RODI or the organizers authorize it.

The evaluator's JSON format has not been provided yet. Each element uses the team contract
(SidewallResult in app/contracts.py) plus the status and correction details.

Examples, from backend/:
    python -m scripts.read_sidewall --text "205/55 R16 91V DOT 4B2X 3423"
    python -m scripts.read_sidewall transcripts/ --out-dir results/
    python -m scripts.read_sidewall photos/ --allow-gemini --env-file .env
"""

import argparse
import json
import os
import sys
from collections.abc import Iterable, Iterator
from io import BytesIO
from pathlib import Path
from typing import Any

from PIL import Image

from app.vision import sidewall
from app.vision.sidewall_gemini import SidewallGeminiError
from app.vision.sidewall_parser import parse_sidewall_text

IMAGE_MAX_BYTES = 15_000_000
TEXT_SUFFIXES = {".txt"}
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
_MIME_BY_FORMAT = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}


def analysis_element(element: str, level: int, analysis: sidewall.SidewallAnalysis) -> dict[str, Any]:
    """Map an analysis outcome to the JSON element printed for the evaluator."""
    if analysis.result is not None:
        return {
            "element": element,
            "level": level,
            "status": "ok",
            "result": analysis.result.model_dump(),
        }
    return {
        "element": element,
        "level": level,
        "status": "correction_required",
        "result": None,
        "readable_values": analysis.readable_values,
        "fields_to_correct": list(analysis.fields_to_correct),
    }


def error_element(element: str, level: int, code: str, message: str) -> dict[str, Any]:
    return {
        "element": element,
        "level": level,
        "status": "error",
        "result": None,
        "error": {"code": code, "message": message},
    }


def read_transcript(element: str, transcript: str) -> dict[str, Any]:
    """Level 1: parse a transcription locally and validate it with the same rules as the API."""
    readings = parse_sidewall_text(transcript)
    return analysis_element(element, 1, sidewall.build_sidewall_result(readings))


def image_mime_type(data: bytes) -> str | None:
    """Detect the real format from the bytes, not the extension."""
    try:
        with Image.open(BytesIO(data)) as image:
            return _MIME_BY_FORMAT.get(image.format or "")
    except (OSError, ValueError, Image.DecompressionBombError):
        return None


def read_photo(path: Path, *, allow_gemini: bool) -> dict[str, Any]:
    """Level 2: read a sidewall photo through the Gemini adapter, or explain why it cannot."""
    element = path.name
    if not allow_gemini:
        return error_element(
            element, 2, "SIDEWALL_ANALYSIS_UNAVAILABLE",
            "Photo reading sends the image to Gemini; rerun with --allow-gemini once authorized.",
        )
    data = path.read_bytes()
    if len(data) > IMAGE_MAX_BYTES:
        return error_element(element, 2, "SIDEWALL_IMAGE_TOO_LARGE", "The photo exceeds 15 MB.")
    mime_type = image_mime_type(data)
    if mime_type is None:
        return error_element(element, 2, "INVALID_SIDEWALL_IMAGE", "Use a JPEG, PNG or WebP photo.")
    try:
        analysis = sidewall.analyze_sidewall(data, mime_type, authorized_for_gemini=True)
    except SidewallGeminiError as error:
        return error_element(element, 2, "SIDEWALL_ANALYSIS_UNAVAILABLE", str(error))
    return analysis_element(element, 2, analysis)


def expand_inputs(paths: Iterable[Path]) -> Iterator[Path]:
    """Yield files in the given order; directories contribute their supported files sorted by name."""
    for path in paths:
        if path.is_dir():
            yield from sorted(
                child for child in path.iterdir()
                if child.is_file() and child.suffix.lower() in TEXT_SUFFIXES | IMAGE_SUFFIXES
            )
        else:
            yield path


def process_file(path: Path, *, allow_gemini: bool) -> dict[str, Any]:
    suffix = path.suffix.lower()
    if not path.is_file():
        return error_element(path.name, 0, "INPUT_NOT_FOUND", f"File not found: {path}")
    if suffix in TEXT_SUFFIXES:
        return read_transcript(path.name, path.read_text(encoding="utf-8"))
    if suffix in IMAGE_SUFFIXES:
        return read_photo(path, allow_gemini=allow_gemini)
    return error_element(path.name, 0, "UNSUPPORTED_INPUT", "Use .txt transcripts or JPEG/PNG/WebP photos.")


def load_env_file(path: Path) -> None:
    """Load KEY=VALUE lines without overriding variables that are already set."""
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("\"'"))


def write_outputs(elements: list[dict[str, Any]], out_dir: Path) -> None:
    """Write one <element>.json per element; repeated names get a numeric suffix."""
    out_dir.mkdir(parents=True, exist_ok=True)
    used: set[str] = set()
    for element in elements:
        stem = Path(element["element"]).stem or "element"
        name, counter = stem, 2
        while name in used:
            name, counter = f"{stem}-{counter}", counter + 1
        used.add(name)
        (out_dir / f"{name}.json").write_text(
            json.dumps(element, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Read tire sidewall markings (level 1: .txt transcripts, level 2: photos)."
    )
    parser.add_argument("inputs", nargs="*", type=Path, help=".txt transcripts, photos or directories")
    parser.add_argument("--text", action="append", default=[], help="inline transcript (repeatable)")
    parser.add_argument("--out-dir", type=Path, help="write one JSON file per element here")
    parser.add_argument("--allow-gemini", action="store_true", help="send photos to Gemini (authorized data only)")
    parser.add_argument("--env-file", type=Path, help="load GEMINI_API_KEY and GEMINI_MODEL from this file")
    args = parser.parse_args(argv)
    if not args.inputs and not args.text:
        parser.error("give at least one input path or --text")
    if args.env_file:
        load_env_file(args.env_file)

    elements = [read_transcript(f"text-{index}", text) for index, text in enumerate(args.text, 1)]
    elements += [process_file(path, allow_gemini=args.allow_gemini) for path in expand_inputs(args.inputs)]

    if args.out_dir:
        write_outputs(elements, args.out_dir)
    json.dump(elements, sys.stdout, indent=2, ensure_ascii=False)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
