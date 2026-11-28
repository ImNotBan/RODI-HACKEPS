from typing import Literal

from pydantic import BaseModel, Field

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
    inner_mm: float = Field(ge=0)
    center_mm: float = Field(ge=0)
    outer_mm: float = Field(ge=0)
    minimum_mm: float = Field(ge=0)
    status: TreadStatus
    confidence: float = Field(ge=0, le=1)


class TireResult(BaseModel):
    position: TirePosition
    sidewall: SidewallResult
    tread: TreadResult
    recommendation: str


class DamageEvidence(BaseModel):
    timestamp_seconds: float = Field(ge=0)
    mime_type: Literal["image/jpeg"]
    image_base64: str = Field(min_length=1)


class DamageResult(BaseModel):
    id: str
    damage_type: str
    location: str
    severity: Literal["low", "medium", "high"]
    description: str
    evidence_available: bool
    evidence: DamageEvidence | None = None
    confidence: float = Field(ge=0, le=1)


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
