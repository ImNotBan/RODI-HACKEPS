/**
 * Dades de l'informe (FR-06, FR-08, FR-09): reuneix l'estat de la inspecció i marca, camp a camp,
 * què ve de la IA i què s'ha introduït a mà. Funcions pures, sense React.
 *
 * - buildReportData()     → dades completes: fitxa del taller (WorkshopSheet).
 * - toCustomerReport()    → resum per al client (CustomerReport).
 *
 * Origen de cada valor:
 *   ai       valor de l'API (també si l'usuari l'ha confirmat sense canviar-lo al formulari)
 *   manual   valor introduït o modificat a mà
 *   missing  no n'hi ha cap
 * `mock` indica que el valor de la IA és simulat: l'informe no l'ha de presentar com a real.
 *
 * Pendent: el format i el contingut mínim de l'informe (Q-08) i el de danys (Q-09).
 * Aquí no s'escriu cap text de recomanació; les plantilles de l'Edmon el redacten a partir de l'estat.
 */

import type {
  DamageResult,
  SidewallResult,
  TirePosition,
  TreadResult,
  TreadStatus,
} from '../services/api-types'
import type {
  AnalysisRecord,
  InspectionData,
  SidewallCorrection,
  TreadCorrection,
  VehicleDraft,
} from '../store/inspection.store'
import { tryClassifyTread, worstTreadStatus } from './tread-status'
import { WHEEL_IDS, WHEEL_POSITIONS, type WheelId } from './wheel-positions'

// --- Tipus ------------------------------------------------------------------

export type FieldSource = 'ai' | 'manual' | 'missing'
/** Resum de l'origen d'un bloc (flanc o profunditat). */
export type BlockSource = 'ai' | 'manual' | 'mixed' | 'missing'

export interface SourcedValue<T> {
  value: T | null
  source: FieldSource
}

export type SidewallField = keyof SidewallCorrection

export interface SidewallReport {
  fields: { [K in SidewallField]: SourcedValue<SidewallResult[K]> }
  source: BlockSource
  /** Confiança de la IA; null si no s'ha fet servir cap valor de la IA. */
  aiConfidence: number | null
  /** Algun valor de la IA d'aquest bloc és simulat. */
  mock: boolean
}

export type TreadZone = keyof TreadCorrection

export interface TreadReport {
  zones: Record<TreadZone, SourcedValue<number>>
  minimum_mm: number | null
  status: TreadStatus | null
  /** ai: estat retornat per l'API · computed: calculat amb lib/tread-status a partir dels valors finals. */
  statusSource: 'ai' | 'computed' | 'missing'
  source: BlockSource
  aiConfidence: number | null
  mock: boolean
  /** Zones que l'anàlisi no ha pogut llegir i encara no tenen valor, amb el motiu de l'API. */
  failedZones: Partial<Record<TreadApiZone, string>>
}

/** Nom de la zona a l'API (failed_zones). */
export type TreadApiZone = 'inner' | 'center' | 'outer'

const API_ZONE: Record<TreadZone, TreadApiZone> = { inner_mm: 'inner', center_mm: 'center', outer_mm: 'outer' }

export interface TireReport {
  wheel: WheelId
  label: string
  position: TirePosition
  sidewall: SidewallReport
  tread: TreadReport
  complete: boolean
}

export interface DamagesReport {
  analyzed: boolean
  mock: boolean
  /** Danys detectats, sense els descartats a la revisió. */
  items: DamageResult[]
  /** Id dels danys confirmats per una persona; la resta d'items estan pendents de revisar. */
  confirmedIds: string[]
  discardedCount: number
}

export interface ReportCompleteness {
  vehicleIdentified: boolean
  completeWheels: number
  totalWheels: number
  missingWheels: WheelId[]
  damagesAnalyzed: boolean
  isComplete: boolean
}

/** Dades completes; són les de la fitxa del taller. */
export interface ReportData {
  startedAt: string | null
  vehicle: VehicleDraft | null
  tires: TireReport[]
  damages: DamagesReport
  overallTreadStatus: TreadStatus | null
  completeness: ReportCompleteness
  /** L'informe mostra algun valor simulat (mock: true). */
  usesMockData: boolean
  /** L'informe mostra algun valor introduït a mà. */
  hasManualData: boolean
}

export type WorkshopSheetData = ReportData

export interface CustomerTireSummary {
  wheel: WheelId
  label: string
  status: TreadStatus | null
  minimum_mm: number | null
  /** Talla del pneumàtic si es coneix completa, p. ex. «205/55 R16 91V». */
  size: string | null
  source: BlockSource
}

export interface CustomerReportData {
  startedAt: string | null
  vehicle: VehicleDraft | null
  overallTreadStatus: TreadStatus | null
  tires: CustomerTireSummary[]
  damages: Pick<DamageResult, 'id' | 'damage_type' | 'location' | 'severity' | 'description'>[]
  isComplete: boolean
  usesMockData: boolean
  hasManualData: boolean
}

// --- Origen dels valors -------------------------------------------------------

/**
 * Valor final d'un camp. Si hi ha correcció, mana la correcció: un null a la correcció vol dir
 * que l'usuari l'ha deixat buit expressament.
 */
function sourced<T>(aiValue: T | undefined, correction: { value: T | null } | null): SourcedValue<T> {
  if (correction) {
    if (correction.value === null) return { value: null, source: 'missing' }
    if (aiValue !== undefined && correction.value === aiValue) return { value: aiValue, source: 'ai' }
    return { value: correction.value, source: 'manual' }
  }
  return aiValue === undefined ? { value: null, source: 'missing' } : { value: aiValue, source: 'ai' }
}

function summarize(sources: FieldSource[]): BlockSource {
  const present = sources.filter((source) => source !== 'missing')
  if (present.length === 0) return 'missing'
  if (present.every((source) => source === 'ai')) return 'ai'
  if (present.every((source) => source === 'manual')) return 'manual'
  return 'mixed'
}

const SIDEWALL_FIELDS: readonly SidewallField[] = [
  'width_mm',
  'aspect_ratio',
  'construction',
  'rim_inches',
  'load_index',
  'load_kg',
  'speed_index',
  'speed_kmh',
  'dot_week',
  'dot_year',
]

const TREAD_ZONES: readonly TreadZone[] = ['inner_mm', 'center_mm', 'outer_mm']

export function buildSidewallReport(
  ai: AnalysisRecord<SidewallResult> | null,
  correction: SidewallCorrection | null,
): SidewallReport {
  const fields = Object.fromEntries(
    SIDEWALL_FIELDS.map((field) => [
      field,
      sourced(ai?.result[field], correction ? { value: correction[field] } : null),
    ]),
  ) as SidewallReport['fields']
  const sources = SIDEWALL_FIELDS.map((field) => fields[field].source)
  const usesAi = sources.includes('ai')
  return {
    fields,
    source: summarize(sources),
    aiConfidence: usesAi && ai ? ai.result.confidence : null,
    mock: usesAi && Boolean(ai?.mock),
  }
}

export function buildTreadReport(
  ai: AnalysisRecord<TreadResult> | null,
  correction: TreadCorrection | null,
): TreadReport {
  const zones = Object.fromEntries(
    TREAD_ZONES.map((zone) => [zone, sourced(ai?.result[zone], correction ? { value: correction[zone] } : null)]),
  ) as TreadReport['zones']
  const sources = TREAD_ZONES.map((zone) => zones[zone].source)
  const source = summarize(sources)
  const usesAi = sources.includes('ai')
  const values = TREAD_ZONES.map((zone) => zones[zone].value)

  let minimum_mm: number | null = null
  let status: TreadStatus | null = null
  let statusSource: TreadReport['statusSource'] = 'missing'

  if (values.every((value): value is number => value !== null)) {
    if (source === 'ai' && ai) {
      // Tots els valors són els de la IA: es respecta el mínim i l'estat que retorna l'API.
      minimum_mm = ai.result.minimum_mm
      status = ai.result.status
      statusSource = 'ai'
    } else {
      minimum_mm = Math.min(...values)
      status = tryClassifyTread(minimum_mm)
      statusSource = status === null ? 'missing' : 'computed'
    }
  }

  const failedZones: TreadReport['failedZones'] = {}
  for (const zone of TREAD_ZONES) {
    const reason = ai?.result.failed_zones?.[API_ZONE[zone]]
    // Un cop la zona té valor (repetida o entrada a mà), el motiu ja no compta.
    if (reason && zones[zone].value === null) failedZones[API_ZONE[zone]] = reason
  }

  return {
    zones,
    minimum_mm,
    status,
    statusSource,
    source,
    aiConfidence: usesAi && ai ? ai.result.confidence : null,
    mock: usesAi && Boolean(ai?.mock),
    failedZones,
  }
}

// --- Informe ------------------------------------------------------------------

export type ReportInput = Pick<InspectionData, 'startedAt' | 'vehicle' | 'wheels' | 'damages'> &
  Partial<Pick<InspectionData, 'damageReview'>>

export function buildReportData(input: ReportInput): ReportData {
  const tires: TireReport[] = WHEEL_IDS.map((wheel) => {
    const state = input.wheels[wheel]
    const sidewall = buildSidewallReport(state.sidewall, state.sidewallCorrection)
    const tread = buildTreadReport(state.tread, state.treadCorrection)
    return {
      wheel,
      label: WHEEL_POSITIONS[wheel].label,
      position: WHEEL_POSITIONS[wheel].apiPosition,
      sidewall,
      tread,
      complete: sidewall.source !== 'missing' && tread.status !== null,
    }
  })

  const review = input.damageReview ?? {}
  const detected = input.damages?.result ?? []
  const items = detected.filter((damage) => review[damage.id] !== 'discarded')
  const damages: DamagesReport = {
    analyzed: input.damages !== null,
    mock: Boolean(input.damages?.mock),
    items,
    confirmedIds: items.filter((damage) => review[damage.id] === 'confirmed').map((damage) => damage.id),
    discardedCount: detected.length - items.length,
  }

  const missingWheels = tires.filter((tire) => !tire.complete).map((tire) => tire.wheel)
  const vehicleIdentified = Boolean(input.vehicle?.plate)
  const completeness: ReportCompleteness = {
    vehicleIdentified,
    completeWheels: tires.length - missingWheels.length,
    totalWheels: tires.length,
    missingWheels,
    damagesAnalyzed: damages.analyzed,
    isComplete: vehicleIdentified && missingWheels.length === 0 && damages.analyzed,
  }

  const blocks = tires.flatMap((tire) => [tire.sidewall, tire.tread])

  return {
    startedAt: input.startedAt,
    vehicle: input.vehicle,
    tires,
    damages,
    overallTreadStatus: worstTreadStatus(tires.map((tire) => tire.tread.status)),
    completeness,
    usesMockData: blocks.some((block) => block.mock) || damages.mock,
    hasManualData: blocks.some((block) => block.source === 'manual' || block.source === 'mixed'),
  }
}

/** «205/55 R16 91V», només si hi ha tots els valors necessaris. */
export function formatTireSize(sidewall: SidewallReport): string | null {
  const { width_mm, aspect_ratio, construction, rim_inches, load_index, speed_index } = sidewall.fields
  if ([width_mm, aspect_ratio, construction, rim_inches].some((field) => field.value === null)) return null
  const base = `${width_mm.value}/${aspect_ratio.value} ${construction.value}${rim_inches.value}`
  const service = load_index.value !== null && speed_index.value !== null ? ` ${load_index.value}${speed_index.value}` : ''
  return base + service
}

export function toCustomerReport(data: ReportData): CustomerReportData {
  return {
    startedAt: data.startedAt,
    vehicle: data.vehicle,
    overallTreadStatus: data.overallTreadStatus,
    tires: data.tires.map((tire) => ({
      wheel: tire.wheel,
      label: tire.label,
      status: tire.tread.status,
      minimum_mm: tire.tread.minimum_mm,
      size: formatTireSize(tire.sidewall),
      source: summarize([
        ...Object.values(tire.sidewall.fields).map((field) => field.source),
        ...Object.values(tire.tread.zones).map((zone) => zone.source),
      ]),
    })),
    damages: data.damages.items.map(({ id, damage_type, location, severity, description }) => ({
      id,
      damage_type,
      location,
      severity,
      description,
    })),
    isComplete: data.completeness.isComplete,
    usesMockData: data.usesMockData,
    hasManualData: data.hasManualData,
  }
}
