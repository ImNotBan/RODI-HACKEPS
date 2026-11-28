import argparse
import json
from dataclasses import asdict
from pathlib import Path

import cv2

from app.algorithms.coin import annotate_coin_estimate, estimate_coin_depth
from app.algorithms.tread import decode_image


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Measure one tread groove using a vertically inserted one-euro coin."
    )
    parser.add_argument("--image", type=Path, required=True)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()

    image = decode_image(args.image.read_bytes())
    estimate = estimate_coin_depth(image)
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        if not cv2.imwrite(str(args.output), annotate_coin_estimate(image, estimate)):
            raise OSError(f"Could not write annotated image: {args.output}")
    print(json.dumps(asdict(estimate), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
