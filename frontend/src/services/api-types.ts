/**
 * Tipus TypeScript del contracte HTTP del backend.
 *
 * Font canònica: docs/api.md i backend/app/contracts.py (models Pydantic).
 * Aquest fitxer només ha de reflectir el contracte, sense afegir-hi camps.
 * Si el backend canvia contracts.py, cal actualitzar-lo aquí i a docs/api.md alhora.
 */

// --- Enumeracions -----------------------------------------------------------

/** contracts.py · TirePosition */
export type TirePosition = 'front_left' | 'front_right' | 'rear_left' | 'rear_right'

/**
 * contracts.py · TreadStatus. docs/api.md · «Valors possibles de status».
 * La frontera exacta de 4,0 mm està pendent (Q-06): el frontend no la recalcula.
 */
export type TreadStatus = 'illegal' | 'replace' | 'plan' | 'ok'

/** contracts.py · DamageResult.severity */
export type DamageSeverity = 'low' | 'medium' | 'high'

/** contracts.py · ReportResult.overall_status */
export type OverallStatus = 'ok' | 'attention' | 'urgent'

/** contracts.py · InspectionMetadata.status */
export type InspectionStatus = 'draft' | 'processing' | 'completed'

// --- Models de resultat (contracts.py) --------------------------------------

/** contracts.py · SidewallResult */
export interface SidewallResult {
  width_mm: number // int
  aspect_ratio: number // int
  construction: string
  rim_inches: number // int
  load_index: number // int
  load_kg: number // int
  speed_index: string
  speed_kmh: number // int
  dot_week: number // int
  dot_year: number // int
  /** 0 ≤ confidence ≤ 1 */
  confidence: number
}

/** contracts.py · TreadResult */
export interface TreadResult {
  inner_mm: number
  center_mm: number
  outer_mm: number
  minimum_mm: number
  status: TreadStatus
  /** 0 ≤ confidence ≤ 1 */
  confidence: number
}

/** contracts.py · TireResult */
export interface TireResult {
  position: TirePosition
  sidewall: SidewallResult
  tread: TreadResult
  recommendation: string
}

/** contracts.py · DamageResult. damage_type i location són text lliure al contracte. */
export interface DamageResult {
  id: string
  damage_type: string
  location: string
  severity: DamageSeverity
  description: string
  evidence_available: boolean
  /** 0 ≤ confidence ≤ 1 */
  confidence: number
}

/** contracts.py · ReportResult */
export interface ReportResult {
  overall_status: OverallStatus
  summary: string
  recommendations: string[]
}

/** contracts.py · VehicleResult */
export interface VehicleResult {
  plate: string
  make: string
  model: string
  color: string
  /** int ≥ 0 */
  mileage_km: number
}

/** contracts.py · InspectionMetadata. created_at és un str (ISO 8601 a l'exemple). */
export interface InspectionMetadata {
  id: string
  created_at: string
  status: InspectionStatus
}

/** contracts.py · InspectionResult. Resposta de GET /api/mock/inspection. */
export interface InspectionResult {
  mock: boolean
  vehicle: VehicleResult
  inspection: InspectionMetadata
  tires: TireResult[]
  damages: DamageResult[]
  report: ReportResult
}

// --- Respostes dels endpoints (docs/api.md · backend/app/main.py) -----------

/** GET /api/health. main.py el tipa com dict[str, str | bool]; docs/api.md mostra aquests dos camps. */
export interface HealthResponse {
  status: string
  mock: boolean
}

/**
 * POST /api/analyze/sidewall.
 * filename prové d'UploadFile.filename (Starlette), que admet None; docs/api.md hi mostra un string.
 */
export interface SidewallAnalysisResponse {
  mock: boolean
  filename: string | null
  result: SidewallResult
}

/** POST /api/analyze/tread. Vegeu la nota de filename a SidewallAnalysisResponse. */
export interface TreadAnalysisResponse {
  mock: boolean
  filenames: (string | null)[]
  result: TreadResult
}

/** POST /api/analyze/damages. Vegeu la nota de filename a SidewallAnalysisResponse. */
export interface DamagesAnalysisResponse {
  mock: boolean
  filename: string | null
  result: DamageResult[]
}

// --- Errors (docs/api.md · «Errors») ----------------------------------------

/** Codis d'error documentats a docs/api.md. */
export type DocumentedApiErrorCode = 'UNSUPPORTED_MEDIA_TYPE' | 'INVALID_IMAGE_COUNT'

/** Cos d'error documentat: { "detail": { "code", "message" } }. */
export interface ApiErrorBody {
  detail: {
    code: string
    message: string
  }
}
