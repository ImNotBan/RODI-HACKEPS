import base64
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import cv2

from ..contracts import DamageEvidence, DamageRegion, DamageResult, ReportResult
from .damage_gemini import (
    DamageGeminiError,
    GeminiDamage,
    request_gemini_damage_report,
)


@dataclass(frozen=True)
class DamageAnalysis:
    damages: list[DamageResult]
    report: ReportResult


_MAX_VIDEO_SECONDS = 600.0
_MAX_EVIDENCE_EDGE = 1280


def _video_duration(capture: cv2.VideoCapture) -> float:
    fps = capture.get(cv2.CAP_PROP_FPS)
    frame_count = capture.get(cv2.CAP_PROP_FRAME_COUNT)
    if fps <= 0 or frame_count <= 0:
        raise DamageGeminiError("Could not read the video duration.")
    duration = frame_count / fps
    if duration > _MAX_VIDEO_SECONDS:
        raise DamageGeminiError("The uploaded video is longer than 10 minutes.")
    return duration


def _inspect_video(video_path: Path) -> float:
    """Reject undecodable or unreasonable video before any external transfer."""
    capture = cv2.VideoCapture(str(video_path))
    try:
        if not capture.isOpened():
            raise DamageGeminiError("Could not decode the uploaded video.")
        duration = _video_duration(capture)
        ok, frame = capture.read()
        if not ok or frame is None or frame.size == 0:
            raise DamageGeminiError("The uploaded video contains no readable frames.")
        return duration
    finally:
        capture.release()


def _extract_evidence(
    capture: cv2.VideoCapture, finding: GeminiDamage, duration: float
) -> DamageEvidence:
    if finding.timestamp_seconds >= duration:
        raise DamageGeminiError("Gemini returned a timestamp outside the video.")
    capture.set(cv2.CAP_PROP_POS_MSEC, finding.timestamp_seconds * 1000)
    ok, frame = capture.read()
    if not ok or frame is None:
        raise DamageGeminiError("Could not extract the evidence timestamp from the video.")
    height, width = frame.shape[:2]
    longest_edge = max(height, width)
    if longest_edge > _MAX_EVIDENCE_EDGE:
        scale = _MAX_EVIDENCE_EDGE / longest_edge
        frame = cv2.resize(
            frame,
            (round(width * scale), round(height * scale)),
            interpolation=cv2.INTER_AREA,
        )
    encoded, jpeg = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 90])
    if not encoded:
        raise DamageGeminiError("Could not encode the evidence frame.")
    return DamageEvidence(
        timestamp_seconds=finding.timestamp_seconds,
        mime_type="image/jpeg",
        image_base64=base64.b64encode(jpeg.tobytes()).decode("ascii"),
        region=_region_from_box(finding.box_2d),
    )


def _region_from_box(box: list[int] | None) -> DamageRegion | None:
    """Convert Gemini's [ymin, xmin, ymax, xmax] (0-1000) into frame fractions.

    The frame keeps its aspect ratio when resized, so fractions stay valid. The box is
    approximate: Gemini samples the video at 2 fps and the frame is read at the exact time.
    """
    if box is None:
        return None
    ymin, xmin, ymax, xmax = (value / 1000 for value in box)
    return DamageRegion(x=xmin, y=ymin, width=xmax - xmin, height=ymax - ymin)


def _build_report(damages: list[DamageResult]) -> ReportResult:
    if not damages:
        return ReportResult(
            overall_status="ok",
            summary="No s'ha identificat cap possible dany visible en el vídeo.",
            recommendations=[
                "Revisar visualment el vehicle: el resultat automàtic encara no està calibrat."
            ],
        )
    overall_status = "urgent" if any(d.severity == "high" for d in damages) else "attention"
    if len(damages) == 1:
        summary = (
            "S'ha identificat 1 possible dany visible; "
            "el resultat requereix confirmació humana."
        )
    else:
        summary = (
            f"S'han identificat {len(damages)} possibles danys visibles; "
            "el resultat requereix confirmació humana."
        )
    doubtful = sum(1 for damage in damages if damage.certainty == "possible")
    if doubtful:
        summary += f" {doubtful} {'és dubtós' if doubtful == 1 else 'són dubtosos'}: cal verificar-los amb el client."

    return ReportResult(
        overall_status=overall_status,
        summary=summary,
        recommendations=[
            "Revisar manualment cada fotograma indicat abans d'incorporar-lo a la fitxa d'entrada."
        ],
    )


def analyze_damage_video(
    video_path: Path,
    mime_type: str,
    *,
    authorized_for_gemini: bool,
    client_factory: Callable[[str], Any] | None = None,
    sleep: Callable[[float], None] | None = None,
) -> DamageAnalysis:
    """Run remote visible-damage detection and create local JPEG evidence frames."""
    duration = _inspect_video(video_path)
    request_kwargs: dict[str, Any] = {
        "authorized_for_gemini": authorized_for_gemini,
    }
    if client_factory is not None:
        request_kwargs["client_factory"] = client_factory
    if sleep is not None:
        request_kwargs["sleep"] = sleep
    raw_report = request_gemini_damage_report(video_path, mime_type, **request_kwargs)

    capture = cv2.VideoCapture(str(video_path))
    try:
        if not capture.isOpened():
            raise DamageGeminiError("Could not decode the uploaded video.")
        results = []
        for index, finding in enumerate(raw_report.damages, start=1):
            evidence = _extract_evidence(capture, finding, duration)
            results.append(
                DamageResult(
                    id=f"damage-{index:03d}",
                    damage_type=finding.damage_type,
                    location=finding.location,
                    severity=finding.severity,
                    description=finding.description,
                    evidence_available=True,
                    evidence=evidence,
                    confidence=0.0,
                    certainty=finding.certainty,
                )
            )
    finally:
        capture.release()

    return DamageAnalysis(damages=results, report=_build_report(results))
