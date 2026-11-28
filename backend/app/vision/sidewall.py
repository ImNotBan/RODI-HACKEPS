from collections.abc import Mapping
from dataclasses import dataclass

from ..contracts import SidewallResult
from .sidewall_gemini import extract_gemini_readings
from .sidewall_parser import FieldReading, SidewallField, normalize_readings
from .sidewall_ratings import lookup_load_kg, lookup_speed_kmh

_PROMPTS: dict[SidewallField, str] = {
    "width_mm": "Enter the width before the slash in the tire size, for example 205 in 205/55.",
    "aspect_ratio": "Enter the profile after the slash, for example 55 in 205/55.",
    "construction": "Enter the construction code after the profile, for example R in R16.",
    "rim_inches": "Enter the rim diameter after the construction code, for example 16 in R16.",
    "load_index": "Enter the number after the tire size, for example 91 in 91V.",
    "speed_index": "Enter the speed letter after the load index, for example V in 91V.",
    "dot_date": "Enter the final four digits of the DOT code. If absent, check the opposite side.",
}


@dataclass
class SidewallAnalysis:
    """Internal outcome with a complete result or fields needing worker input."""

    result: SidewallResult | None
    readable_values: dict[SidewallField, str]
    fields_to_correct: tuple[SidewallField, ...]


def analyze_sidewall(
    image: bytes, mime_type: str, *, authorized_for_gemini: bool
) -> SidewallAnalysis:
    """Send approved upload bytes to the Gemini adapter and pass readings to the builder."""
    readings = extract_gemini_readings(
        image, mime_type, authorized_for_gemini=authorized_for_gemini
    )
    return build_sidewall_result(readings)


def build_sidewall_result(
    readings: Mapping[SidewallField, FieldReading],
) -> SidewallAnalysis:
    """Turn field readings into a contract result or return values for manual correction."""
    values = {
        field: reading["text"]
        for field, reading in normalize_readings(readings).items()
        if reading["text"] is not None
    }
    load_kg = lookup_load_kg(int(values["load_index"])) if "load_index" in values else None
    speed_kmh = lookup_speed_kmh(values.get("speed_index", ""))
    if load_kg is None:
        values.pop("load_index", None)
    if speed_kmh is None:
        values.pop("speed_index", None)

    missing = tuple(field for field in _PROMPTS if field not in values)
    if missing:
        return SidewallAnalysis(None, values, missing)

    assert load_kg is not None and speed_kmh is not None
    dot = values["dot_date"]
    result = SidewallResult(
        width_mm=int(values["width_mm"]),
        aspect_ratio=int(values["aspect_ratio"]),
        construction=values["construction"],
        rim_inches=int(values["rim_inches"]),
        load_index=int(values["load_index"]),
        load_kg=load_kg,
        speed_index=values["speed_index"],
        speed_kmh=speed_kmh,
        dot_week=int(dot[:2]),
        dot_year=2000 + int(dot[2:]),
        # Zero is the contract placeholder until recognition confidence is calibrated.
        confidence=0.0,
    )
    return SidewallAnalysis(result, values, ())


def apply_manual_corrections(
    readings: Mapping[SidewallField, FieldReading],
    corrections: Mapping[SidewallField, str],
) -> SidewallAnalysis:
    """Merge worker entries over existing readings and send them back through validation."""
    merged = dict(readings)
    for field, text in corrections.items():
        merged[field] = {"status": "readable", "text": text}
    return build_sidewall_result(merged)


def correction_prompt(field: SidewallField) -> str:
    """Read the field identifier and return the worker's sidewall lookup instruction."""
    return _PROMPTS[field]
