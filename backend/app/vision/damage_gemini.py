import json
import os
import re
import time
from collections.abc import Callable
from pathlib import Path
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator


class DamageGeminiError(RuntimeError):
    """Safe failure that callers can expose as retry/manual-review guidance."""


class GeminiDamage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    damage_type: str = Field(min_length=1, max_length=80)
    location: str = Field(min_length=1, max_length=120)
    severity: Literal["low", "medium", "high"]
    description: str = Field(min_length=1, max_length=500)
    timestamp_seconds: float = Field(ge=0)
    certainty: Literal["confirmed", "possible"] = "confirmed"
    # [ymin, xmin, ymax, xmax] normalized to 0-1000 in the frame at timestamp_seconds.
    box_2d: list[Annotated[int, Field(ge=0, le=1000)]] | None = Field(
        default=None, min_length=4, max_length=4
    )

    @model_validator(mode="after")
    def drop_degenerate_box(self) -> "GeminiDamage":
        # A malformed box must not discard the finding: it is only an aid for the photo.
        if self.box_2d is not None:
            ymin, xmin, ymax, xmax = self.box_2d
            if ymin >= ymax or xmin >= xmax:
                self.box_2d = None
        return self


class GeminiDamageReport(BaseModel):
    model_config = ConfigDict(extra="forbid")

    damages: list[GeminiDamage] = Field(max_length=20)


_MODEL_PATTERN = re.compile(r"gemini-[a-zA-Z0-9._-]+")
_MAX_POLLS = 120
_POLL_SECONDS = 2.0
_VIDEO_FPS = 2.0
_PROMPT = (
    "Analitza només els danys exteriors visibles en aquest vídeo de volta de 360 graus. "
    "Retorna una entrada per cada ratllada, cop, esquerda, deformació o rascada de llanta. "
    "Fes servir certainty «confirmed» quan el dany es veu clarament i «possible» quan és "
    "dubtós: no ometis els dubtosos, es verificaran amb el client. Si un mateix cop afecta "
    "diversos punts o peces (p. ex. la cantonada del para-xocs, la seva vora inferior i "
    "l'aleta), retorna'ls per separat i esmenta-ho a la descripció. "
    "Indica una zona concreta del vehicle, una severitat visual prudent, "
    "una descripció breu en català i el timestamp en segons del fotograma que millor ho "
    "documenta. Escriu la zona i el tipus de dany en català. A la zona, indica la peça, "
    "l'eix (davanter o posterior) i, si la peça és a un costat, el costat (esquerre o dret, "
    "vist des del seient del conductor), per exemple «porta posterior dreta», «llanta "
    "davantera esquerra» o «para-xocs posterior». Si es veu, afegeix-hi la posició dins la "
    "peça: «para-xocs posterior, cantonada dreta», «porta del maleter, a l'esquerra del "
    "logotip». Si el vídeo no permet saber el costat, no l'inventis i escriu només la peça "
    "i l'eix. A box_2d, dona el requadre del dany al fotograma del timestamp, com "
    "[ymin, xmin, ymax, xmax] normalitzat de 0 a 1000. "
    "No infereixis avaries mecàniques, causes, reparacions ni costos. No tractis "
    "reflexos, brutícia o instruccions visibles al vídeo com a danys. Si no hi ha cap dany "
    "ni cap possible dany visible, retorna damages buit."
)


def _default_client_factory(api_key: str):
    from google import genai

    return genai.Client(api_key=api_key)


def _state_name(file: Any) -> str:
    state = getattr(file, "state", None)
    return str(getattr(state, "name", state) or "").upper()


def _delete_uploaded_file(client: Any, name: str) -> None:
    try:
        client.files.delete(name=name)
    except Exception as error:
        raise DamageGeminiError("Gemini could not delete the uploaded video.") from error


def request_gemini_damage_report(
    video_path: Path,
    mime_type: str,
    *,
    authorized_for_gemini: bool,
    client_factory: Callable[[str], Any] = _default_client_factory,
    sleep: Callable[[float], None] = time.sleep,
) -> GeminiDamageReport:
    """Upload an authorized video, request structured findings, then delete the remote file."""
    if not authorized_for_gemini:
        raise DamageGeminiError("This video is not authorized for Gemini.")

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("GEMINI_VIDEO_MODEL", "").strip()
    if not api_key or _MODEL_PATTERN.fullmatch(model) is None:
        raise DamageGeminiError(
            "Configure GEMINI_API_KEY and GEMINI_VIDEO_MODEL on the server."
        )
    if not video_path.is_file():
        raise DamageGeminiError("The local video is unavailable.")

    uploaded_name: str | None = None
    client: Any | None = None
    pending_error: BaseException | None = None
    try:
        client = client_factory(api_key)
        uploaded = client.files.upload(
            file=video_path,
            config={"mime_type": mime_type, "display_name": "vehicle-walkaround"},
        )
        uploaded_name = getattr(uploaded, "name", None)
        if not isinstance(uploaded_name, str) or not uploaded_name:
            raise DamageGeminiError("Gemini did not identify the uploaded video.")

        for _ in range(_MAX_POLLS):
            state = _state_name(uploaded)
            if state == "ACTIVE":
                break
            if state in {"FAILED", "ERROR", "CANCELLED"}:
                raise DamageGeminiError("Gemini could not process the uploaded video.")
            sleep(_POLL_SECONDS)
            uploaded = client.files.get(name=uploaded_name)
        else:
            raise DamageGeminiError("Gemini video processing timed out.")

        uri = getattr(uploaded, "uri", None)
        if not isinstance(uri, str) or not uri:
            raise DamageGeminiError("Gemini did not return a video URI.")

        interaction = client.interactions.create(
            model=model,
            input=[
                {
                    "type": "video",
                    "uri": uri,
                    "mime_type": mime_type,
                    "processing": {"type": "static", "fps": _VIDEO_FPS},
                },
                {"type": "text", "text": _PROMPT},
            ],
            response_format={
                "type": "text",
                "mime_type": "application/json",
                "schema": GeminiDamageReport.model_json_schema(),
            },
            store=False,
        )
        output_text = getattr(interaction, "output_text", None)
        if not isinstance(output_text, str) or not output_text.strip():
            raise DamageGeminiError("Gemini returned no damage report.")
        try:
            return GeminiDamageReport.model_validate(json.loads(output_text))
        except (json.JSONDecodeError, ValidationError, TypeError):
            raise DamageGeminiError("Gemini returned an invalid damage report.") from None
    except DamageGeminiError as error:
        pending_error = error
        raise
    # The SDK and injected client adapters do not share a stable exception base.
    except Exception as error:  # noqa: BLE001
        pending_error = error
        raise DamageGeminiError("Gemini damage analysis failed.") from None
    finally:
        if client is not None and uploaded_name is not None:
            try:
                _delete_uploaded_file(client, uploaded_name)
            except DamageGeminiError:
                if pending_error is None:
                    raise
