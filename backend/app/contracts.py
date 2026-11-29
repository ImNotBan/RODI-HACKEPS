from typing import Literal

from pydantic import BaseModel, Field, model_validator

TirePosition = Literal[
    "front_left",
    "front_right",
    "rear_left",
    "rear_right",
]
TreadStatus = Literal["illegal", "replace", "plan", "ok"]


class SidewallResult(BaseModel):
    width_mm: int
    aspect_ratio: int
    construction: str
    rim_inches: int
    load_index: int
    load_kg: int
    speed_index: str
    speed_kmh: int
    dot_week: int
    dot_year: int
    confidence: float = Field(ge=0, le=1)


class TreadResult(BaseModel):
    # null when that zone could not be read; failed_zones then says why.
    inner_mm: float | None = Field(default=None, ge=0)
    center_mm: float | None = Field(default=None, ge=0)
    outer_mm: float | None = Field(default=None, ge=0)
    # Minimum and status of the zones that were measured.
    minimum_mm: float = Field(ge=0)
    status: TreadStatus
    confidence: float = Field(ge=0, le=1)
    failed_zones: dict[str, str] = Field(default_factory=dict)


class TireResult(BaseModel):
    position: TirePosition
    sidewall: SidewallResult
    tread: TreadResult
    recommendation: str


class DamageRegion(BaseModel):
    """Approximate damage box inside the evidence frame, as fractions of its width and height."""

    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    width: float = Field(gt=0, le=1)
    height: float = Field(gt=0, le=1)


class DamageEvidence(BaseModel):
    timestamp_seconds: float = Field(ge=0)
    mime_type: Literal["image/jpeg"]
    image_base64: str = Field(min_length=1)
    # Optional: only when the provider located the damage inside the frame.
    region: DamageRegion | None = None


class DamageResult(BaseModel):
    id: str
    damage_type: str
    location: str
    severity: Literal["low", "medium", "high"]
    description: str
    evidence_available: bool
    evidence: DamageEvidence | None = None
    confidence: float = Field(ge=0, le=1)
    # confirmed: clearly visible; possible: doubtful, to verify with the customer.
    # None when the source does not say (synthetic data, older responses).
    certainty: Literal["confirmed", "possible"] | None = None

    @model_validator(mode="after")
    def evidence_flag_matches_payload(self) -> "DamageResult":
        if self.evidence_available != (self.evidence is not None):
            raise ValueError(
                "evidence_available must match whether evidence is present"
            )
        return self


class ReportResult(BaseModel):
    overall_status: Literal["ok", "attention", "urgent"]
    summary: str
    recommendations: list[str]


class VehicleResult(BaseModel):
    plate: str
    make: str
    model: str
    color: str
    mileage_km: int = Field(ge=0)


class InspectionMetadata(BaseModel):
    id: str
    created_at: str
    status: Literal["draft", "processing", "completed"]


class InspectionResult(BaseModel):
    mock: bool
    vehicle: VehicleResult
    inspection: InspectionMetadata
    tires: list[TireResult]
    damages: list[DamageResult]
    report: ReportResult


class PlateAnalysisResponse(BaseModel):
    plate: str | None
    confidence: float = Field(ge=0, le=1)
    # False: local OCR read the photo. True: the OCR models are not installed (no reading).
    mock: bool


class HealthResponse(BaseModel):
    status: Literal["ok"]
    mock: bool


class SidewallAnalysisResponse(BaseModel):
    mock: bool
    filename: str | None
    result: SidewallResult


class TreadAnalysisResponse(BaseModel):
    mock: bool
    filenames: list[str | None] = Field(min_length=3, max_length=3)
    result: TreadResult


class DamagesAnalysisResponse(BaseModel):
    mock: bool
    filename: str | None
    result: list[DamageResult]
    report: ReportResult
