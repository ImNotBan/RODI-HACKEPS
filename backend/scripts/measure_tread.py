import argparse
import json
from pathlib import Path

from app.algorithms.tread import decode_image, measure_tread


def _read_image(path: Path):
    return decode_image(path.read_bytes())


def main() -> None:
    parser = argparse.ArgumentParser(
        description=(
            "Measure inner, center and outer tread depth from three one-euro coin photos."
        )
    )
    parser.add_argument("--inner", type=Path, required=True)
    parser.add_argument("--center", type=Path, required=True)
    parser.add_argument("--outer", type=Path, required=True)
    args = parser.parse_args()

    result = measure_tread(
        {
            "inner": _read_image(args.inner),
            "center": _read_image(args.center),
            "outer": _read_image(args.outer),
        }
    )
    print(json.dumps(result.model_dump(), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
