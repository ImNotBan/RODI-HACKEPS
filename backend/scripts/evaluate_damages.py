"""Compare the damages detected in a 360° video with a reference annotation (level 5).

The reference is written by a person from the annotated video. It is RODI material, so it
lives outside version control (data/private/ is git-ignored); see
backend/eval/damage_reference.example.json for the format.

The prediction is the JSON returned by POST /api/analyze/damages (or just its "result" list).
Each predicted `location` is read as part + axis + side with the same vocabulary the app uses
(Catalan, Spanish, English). A reference damage is found when a prediction has the same part
and a compatible axis; the side is reported separately (right, wrong or not given).

Example, from backend/:
    python -m scripts.evaluate_damages \
        --reference ../data/private/toyota_reference.json \
        --predicted ../data/private/toyota_predicted.json
"""

import argparse
import json
import re
import sys
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import Any

# Order matters: the most specific parts first ("porta del maleter" is the trunk, not a door).
_PARTS: list[tuple[str, str]] = [
    ("mirror", r"retrovisor\w*|mirall\w*|mirror\w*|espejo\w*"),
    ("wheel", r"llanta|llantes|llanta\w*|roda|rodes|rueda\w*|rim|rims|wheel\w*|tyre\w*|tire\w*|pneumatic\w*|neumatic\w*"),
    ("trunk", r"maleter|porto|porton|portaequipatges|trunk|boot|tailgate|maletero"),
    ("bumper", r"para ?xocs|paraxocs|para ?golpes|paragolpes|parachoques|bumper\w*"),
    ("windshield", r"parabris\w*|windshield|windscreen"),
    ("rear_window", r"lluna|luneta|rear window"),
    ("light", r"far|fars|faro\w*|headlight\w*|pilot\w*|piloto\w*|taillight\w*"),
    ("hood", r"capo|capot|hood|bonnet"),
    ("roof", r"sostre|teulada|techo|roof"),
    ("door", r"porta|portes|puerta\w*|door\w*"),
    ("fender", r"aleta\w*|guardafang\w*|guardabarro\w*|fender\w*|quarter"),
    ("side", r"lateral\w*|costat|side|panel\w*|estrep|faldo\w*|bajos|rocker|sill\w*"),
]
_LEFT = re.compile(r"\b(esquerr\w*|izquierd\w*|left)\b")
_RIGHT = re.compile(r"\b(dret|dreta|drets|dretes|derech\w*|right)\b")
_FRONT = re.compile(r"\b(davant\w*|delanter\w*|frontal\w*|front|anterior\w*)\b")
_REAR = re.compile(r"\b(darrere|darrera|posterior\w*|traser\w*|rear|back)\b")

PARTS = {name for name, _ in _PARTS}
AXES = {"front", "rear"}
SIDES = {"left", "right"}


@dataclass(frozen=True)
class Place:
    part: str | None
    axis: str | None
    side: str | None


def _normalize(text: str) -> str:
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(char for char in text if unicodedata.category(char) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[_\-·.,;:()]", " ", text)).strip()


def read_place(location: str) -> Place:
    """Read part, axis and side from free text such as 'para-xocs posterior, cantonada dreta'."""
    text = _normalize(location)
    part = next((name for name, pattern in _PARTS if re.search(rf"\b({pattern})\b", text)), None)
    side = "left" if _LEFT.search(text) else "right" if _RIGHT.search(text) else None
    axis = "rear" if _REAR.search(text) else "front" if _FRONT.search(text) else None
    if part == "trunk":
        axis = "rear"
    return Place(part, axis, side)


@dataclass(frozen=True)
class Reference:
    id: str
    label: str
    status: str
    place: Place


def _choice(record: dict[str, Any], key: str, allowed: set[str]) -> str | None:
    value = record.get(key)
    if value is None:
        return None
    if value not in allowed:
        raise ValueError(f"Invalid {key} {value!r} in reference {record.get('id')!r}.")
    return value


def read_reference(path: Path) -> list[Reference]:
    data = json.loads(path.read_text(encoding="utf-8"))
    items = data["damages"] if isinstance(data, dict) else data
    references = []
    for record in items:
        part = _choice(record, "part", PARTS)
        if part is None:
            raise ValueError(f"Reference {record.get('id')!r} needs a part.")
        place = Place(part, _choice(record, "axis", AXES), _choice(record, "side", SIDES))
        status = record.get("status", "confirmed")
        if status not in {"confirmed", "possible"}:
            raise ValueError(f"Invalid status {status!r} in reference {record.get('id')!r}.")
        references.append(Reference(str(record["id"]), str(record.get("label", "")), status, place))
    return references


def read_predicted(path: Path) -> list[dict[str, Any]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    items = data.get("result", []) if isinstance(data, dict) else data
    if not isinstance(items, list):
        raise TypeError("The prediction must be the API response or its 'result' list.")
    return items


def _axis_compatible(reference: Place, predicted: Place) -> bool:
    return reference.axis is None or predicted.axis is None or reference.axis == predicted.axis


def _side_result(reference: Place, predicted: Place) -> str:
    if reference.side is None:
        return "n/a"
    if predicted.side is None:
        return "missing"
    return "ok" if predicted.side == reference.side else "wrong"


def evaluate(references: list[Reference], predicted: list[dict[str, Any]]) -> dict[str, Any]:
    places = [read_place(str(item.get("location", ""))) for item in predicted]
    unused = set(range(len(predicted)))
    matches = []
    missed = []
    for reference in references:
        candidates = [
            index for index in sorted(unused)
            if places[index].part == reference.place.part
            and _axis_compatible(reference.place, places[index])
        ]
        # Prefer the prediction on the right side, then one that does not say the side.
        candidates.sort(key=lambda index: {"ok": 0, "n/a": 0, "missing": 1, "wrong": 2}[
            _side_result(reference.place, places[index])
        ])
        if not candidates:
            missed.append({"id": reference.id, "label": reference.label, "status": reference.status})
            continue
        index = candidates[0]
        unused.discard(index)
        matches.append({
            "reference": reference.id,
            "label": reference.label,
            "status": reference.status,
            "predicted": predicted[index].get("location"),
            "side": _side_result(reference.place, places[index]),
            "predicted_certainty": predicted[index].get("certainty"),
        })
    extra = [{"location": predicted[index].get("location"), "certainty": predicted[index].get("certainty")}
             for index in sorted(unused)]
    confirmed = [reference for reference in references if reference.status == "confirmed"]
    found_ids = {match["reference"] for match in matches}
    return {
        "summary": {
            "reference": len(references),
            "predicted": len(predicted),
            "found": len(matches),
            "found_confirmed": sum(1 for reference in confirmed if reference.id in found_ids),
            "reference_confirmed": len(confirmed),
            "side_ok": sum(1 for match in matches if match["side"] == "ok"),
            "side_wrong": sum(1 for match in matches if match["side"] == "wrong"),
            "side_missing": sum(1 for match in matches if match["side"] == "missing"),
            "extra": len(extra),
        },
        "matches": matches,
        "missed": missed,
        "extra": extra,
    }


def format_text(result: dict[str, Any]) -> str:
    s = result["summary"]
    lines = [
        (
            f"Trobats: {s['found']}/{s['reference']} danys de referència "
            f"({s['found_confirmed']}/{s['reference_confirmed']} dels confirmats)."
        ),
        f"Costat: {s['side_ok']} correctes, {s['side_wrong']} equivocats, {s['side_missing']} sense indicar.",
        f"Deteccions sense parella a la referència: {s['extra']} (de {s['predicted']}).",
        "",
    ]
    lines += [f"  ✓ {m['reference']} {m['label']} ← «{m['predicted']}» · costat {m['side']}" for m in result["matches"]]
    lines += [f"  ✗ {m['id']} {m['label']} ({m['status']}): no detectat" for m in result["missed"]]
    lines += [f"  + «{e['location']}»: no és a la referència" for e in result["extra"]]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compare detected damages with a reference annotation.")
    parser.add_argument("--reference", type=Path, required=True, help="reference annotation JSON (private)")
    parser.add_argument("--predicted", type=Path, required=True, help="/api/analyze/damages response JSON")
    parser.add_argument("--json", action="store_true", help="print the full result as JSON")
    args = parser.parse_args(argv)
    result = evaluate(read_reference(args.reference), read_predicted(args.predicted))
    if args.json:
        json.dump(result, sys.stdout, indent=2, ensure_ascii=False)
        sys.stdout.write("\n")
    else:
        print(format_text(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
