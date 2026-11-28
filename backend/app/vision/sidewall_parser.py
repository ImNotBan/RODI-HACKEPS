import re
from collections.abc import Mapping
from datetime import date
from typing import Literal, TypedDict, get_args

SidewallField = Literal[
    "width_mm",
    "aspect_ratio",
    "construction",
    "rim_inches",
    "load_index",
    "speed_index",
    "dot_date",
]
ReadingStatus = Literal["readable", "not_found", "unclear"]


class FieldReading(TypedDict):
    text: str | None
    status: ReadingStatus


SIDEWALL_FIELDS: tuple[SidewallField, ...] = get_args(SidewallField)
_SIZE = re.compile(
    r"(?<![0-9])(?P<width_mm>[0-9]{3})\s*/\s*(?P<aspect_ratio>[0-9]{2,3})"
    r"\s*(?P<construction>ZR|R|D|B|-)\s*(?P<rim_inches>[0-9]{2})(?![0-9.])"
    r"(?:\s*(?P<load_index>[0-9]{2,3})\s*(?P<speed_index>[A-Z])(?![A-Z0-9]))?"
)
_DOT = re.compile(r"\bDOT\b(?:[ \t:-]+[A-Z0-9]{1,8}){0,3}?[ \t:-]*(\b[0-9]{4}\b)")
_PATTERNS = {
    "width_mm": r"[1-9][0-9]{2}",
    "aspect_ratio": r"[1-9][0-9]{1,2}",
    "construction": r"R|ZR|D|B|-",
    "rim_inches": r"[1-9][0-9]",
    "load_index": r"[0-9]{1,3}",
    "speed_index": r"[A-Z]",
    "dot_date": r"[0-9]{4}",
}


def parse_sidewall_text(text: str) -> dict[SidewallField, FieldReading]:
    """Read size, rating and DOT tokens from a transcript and return field readings."""
    text = text.upper()
    candidates: dict[SidewallField, set[str]] = {field: set() for field in SIDEWALL_FIELDS}
    for size in _SIZE.finditer(text):
        for field in SIDEWALL_FIELDS[:-1]:
            value = size.group(field)
            if value is not None:
                candidates[field].add(value)
    candidates["dot_date"].update(_DOT.findall(text))

    readings: dict[SidewallField, FieldReading] = {}
    for field, values in candidates.items():
        if len(values) == 1:
            readings[field] = {"status": "readable", "text": next(iter(values))}
        else:
            readings[field] = {"status": "unclear" if values else "not_found", "text": None}
    return normalize_readings(readings)


def normalize_readings(
    readings: Mapping[SidewallField, FieldReading],
) -> dict[SidewallField, FieldReading]:
    """Validate typed or extracted markings and return normalized readings to the builder."""
    normalized: dict[SidewallField, FieldReading] = {}
    for field in SIDEWALL_FIELDS:
        reading = readings.get(field, {"status": "not_found", "text": None})
        if reading["status"] != "readable":
            normalized[field] = {"status": reading["status"], "text": None}
            continue
        text = (reading["text"] or "").strip().upper()
        valid = bool(re.fullmatch(_PATTERNS[field], text))
        if valid and field == "dot_date":
            week, year = int(text[:2]), 2000 + int(text[2:])
            today = date.today().isocalendar()
            valid = 1 <= week <= 53 and (year, week) <= (today.year, today.week)
        normalized[field] = (
            {"status": "readable", "text": text}
            if valid else {"status": "unclear", "text": None}
        )
    return normalized
