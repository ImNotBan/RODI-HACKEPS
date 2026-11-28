import json
from functools import lru_cache
from pathlib import Path

from .contracts import InspectionResult


FIXTURE_PATH = Path(__file__).parent / "fixtures" / "inspection.json"


@lru_cache(maxsize=1)
def get_mock_inspection() -> InspectionResult:
    """Load and validate the synthetic inspection fixture once."""
    with FIXTURE_PATH.open(encoding="utf-8") as fixture:
        return InspectionResult.model_validate(json.load(fixture))
