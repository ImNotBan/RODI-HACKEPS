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
  /** null quan la zona no s'ha pogut llegir; failed_zones en diu el motiu. */
  inner_mm: number | null
  center_mm: number | null
  outer_mm: number | null
  /** Mínim i estat de les zones mesurades. */
  minimum_mm: number
  status: TreadStatus
  /** 0 ≤ confidence ≤ 1 */
  confidence: number
  /** Zona (inner, center, outer) → motiu, per a les zones que no s'han pogut llegir. */
  failed_zones?: Partial<Record<'inner' | 'center' | 'outer', string>>
}

/** contracts.py · TireResult */
export interface TireResult {
  position: TirePosition
  sidewall: SidewallResult
  tread: TreadResult
  recommendation: string
}

/** contracts.py · DamageRegion. Requadre aproximat del dany, en fraccions (0–1) del fotograma. */
export interface DamageRegion {
  x: number
  y: number
  width: number
  height: number
}

/** contracts.py · DamageEvidence. JPEG inline retornat només per l'anàlisi real de vídeo. */
export interface DamageEvidence {
  timestamp_seconds: number
  mime_type: 'image/jpeg'
  image_base64: string
  /** Opcional: només quan l'anàlisi ha situat el dany dins el fotograma. */
  region?: DamageRegion | null
}

/** confirmed: es veu clarament; possible: dubtós, a verificar amb el client. */
export type DamageCertainty = 'confirmed' | 'possible'

/** contracts.py · DamageResult. damage_type i location són text lliure al contracte. */
export interface DamageResult {
  id: string
  damage_type: string
  location: string
  severity: DamageSeverity
  description: string
  evidence_available: boolean
  /** Pot faltar en dades antigues de sessionStorage; el backend actual retorna l'objecte o null. */
  evidence?: DamageEvidence | null
  /** 0 ≤ confidence ≤ 1 */
  confidence: number
  /** Opcional: falta (o és null) a les dades sintètiques i a respostes antigues. */
  certainty?: DamageCertainty | null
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

/** GET /api/health. */
export interface HealthResponse {
  status: 'ok'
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
  filenames: [string | null, string | null, string | null]
  result: TreadResult
}

/** POST /api/analyze/damages. Vegeu la nota de filename a SidewallAnalysisResponse. */
export interface DamagesAnalysisResponse {
  mock: boolean
  filename: string | null
  result: DamageResult[]
  report: ReportResult
}

// --- Errors (docs/api.md · «Errors») ----------------------------------------

/**
 * Codis d'error documentats a docs/api.md i emesos pel backend actual.
 */
export type DocumentedApiErrorCode =
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'INVALID_IMAGE_COUNT'
  | 'SIDEWALL_CORRECTION_REQUIRED' // 422: cal completar camps del flanc a mà
  | 'SIDEWALL_IMAGE_TOO_LARGE' // 413
  | 'SIDEWALL_ANALYSIS_UNAVAILABLE' // 503: Gemini no disponible; repetir o entrada manual
  | 'TREAD_ANALYSIS_FAILED' // 422: no s'ha detectat bé la moneda d'1 €
  | 'INVALID_TREAD_IMAGE' // 422: imatge no descodificable
  | 'TREAD_IMAGE_TOO_LARGE' // 413
  | 'UNSUPPORTED_DAMAGE_VIDEO_TYPE' // 415: format de vídeo no admès per Gemini
  | 'DAMAGE_VIDEO_TOO_LARGE' // 413
  | 'DAMAGE_ANALYSIS_UNAVAILABLE' // 503: vídeo no analitzable o servei no disponible

/** Cos d'error documentat: { "detail": { "code", "message" } }. */
export interface ApiErrorBody {
  detail: {
    code: string
    message: string
  }
}

// --- Flanc manual (POST /api/analyze/sidewall/manual) ------------------------
// Font: docs/api.md i backend/app/main.py.

/** Camps que accepta el backend com a text. dot_date = 4 dígits SSAA (setmana i any). */
export type SidewallManualField =
  | 'width_mm'
  | 'aspect_ratio'
  | 'construction'
  | 'rim_inches'
  | 'load_index'
  | 'speed_index'
  | 'dot_date'

/** Cos JSON. Els valors de `values` tenen prioritat sobre els de `transcript`. */
export interface SidewallManualRequest {
  filename?: string | null
  transcript?: string
  values?: Partial<Record<SidewallManualField, string>>
}

/** Mateixa forma que l'anàlisi de foto; un resultat complet porta mock: false. */
export type SidewallManualResponse = SidewallAnalysisResponse

/** detail del 422 SIDEWALL_CORRECTION_REQUIRED (tant de la foto com de la ruta manual). */
export interface SidewallCorrectionRequiredDetail {
  code: 'SIDEWALL_CORRECTION_REQUIRED'
  message: string
  /** Valors que el servidor ha pogut llegir, com a text. */
  readable_values: Partial<Record<SidewallManualField, string>>
  /** Camps que cal revisar, amb una indicació (en anglès) del servidor. */
  fields: { field: SidewallManualField; message: string }[]
}
export interface PlateAnalysisResponse {
  plate: string | null
  confidence: number
  mock: boolean
}
