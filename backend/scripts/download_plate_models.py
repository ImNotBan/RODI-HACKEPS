"""Download the two public OpenCV Zoo models used by the local plate OCR (app/vision/plate.py).

Only the models are downloaded; plate photos never leave the machine. The files (~36 MB) go to
backend/models/ (ignored by Git) and are checked against their SHA-256.

    python -m scripts.download_plate_models            # from backend/
    python -m scripts.download_plate_models --dir /srv/backend/models
"""

import argparse
import hashlib
import sys
import urllib.request
from pathlib import Path

from app.vision.plate import DETECTOR_FILE, MODELS_DIR, RECOGNIZER_FILE

# Apache-2.0, https://github.com/opencv/opencv_zoo
MODELS = {
    DETECTOR_FILE: (
        "https://huggingface.co/opencv/text_detection_ppocr/resolve/main/" + DETECTOR_FILE,
        "03f550c6b406fda8bf54bd8327815f6c7e2edd98cea02348c93d879254366587",
    ),
    RECOGNIZER_FILE: (
        "https://huggingface.co/opencv/text_recognition_crnn/resolve/main/" + RECOGNIZER_FILE,
        "a84b1f6e11a65c2d733cb0cc1f014aae3f99051e3f11447dc282faa678eee544",
    ),
}


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dir", type=Path, default=MODELS_DIR, help="destination folder (default: backend/models)")
    args = parser.parse_args(argv)
    args.dir.mkdir(parents=True, exist_ok=True)
    for name, (url, expected) in MODELS.items():
        target = args.dir / name
        if target.is_file() and sha256(target) == expected:
            print(f"ok      {name}")
            continue
        print(f"baixant {name} …")
        partial = target.with_suffix(".part")
        urllib.request.urlretrieve(url, partial)
        if sha256(partial) != expected:
            partial.unlink(missing_ok=True)
            print(f"error: {name} no coincideix amb el SHA-256 esperat", file=sys.stderr)
            return 1
        partial.replace(target)
        print(f"ok      {name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
