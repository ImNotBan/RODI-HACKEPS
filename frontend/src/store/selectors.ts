/**
 * Selectors: tradueixen les dades (inspection.store + cua d'anàlisi + lib/report-data) als tipus
 * VISUALS dels components de l'Edmon. És l'única capa que coneix tots dos mons:
 * els components no importen stores, i els stores no coneixen els estats visuals.
 *
 * Ha substituït les dades de prova de pages/visual-preview.ts (eliminat).
 */

import { useMemo } from 'react'
import type { TreadZoneId, TreadZoneVisual } from '../components/results/TreadZones'
import type { SidewallFieldVisual } from '../components/results/TireDetailPanel'
import { TREAD_STATUS_VISUAL, type VisualStatus } from '../components/ui/status'
import type { DamageMarkerVisual } from '../components/vehicle/types'
import { useReportData } from '../hooks/useReportData'
import type { ReportData, SidewallReport, TireReport, TreadReport, TreadZone } from '../lib/report-data'
import type { DataSource, ReportDamage, ReportTire, ReportTireData } from '../components/report/CustomerReport'
import { buildReportResult } from '../lib/report-text'
import { damageTypeLabel, damageZoneLabel, resolveDamageZone, undamagedAreas, type VehicleArea } from '../lib/damage-zones'
import { formatTreadMm, tryClassifyTread } from '../lib/tread-status'
import { WHEEL_IDS, type WheelId } from '../lib/wheel-positions'
import type {
  DamageRegion,
  DamageResult,
  InspectionMetadata,
  ReportResult,
  SidewallResult,
  TreadResult,
  TreadStatus,
  VehicleResult,
} from '../services/api-types'
import type { ApiError } from '../services/http/client'
import { useAnalysisQueue, type AnalysisJob } from './analysis-queue.store'
import { useInspectionStore, type DamageReview } from './inspection.store'

// --- Formats ------------------------------------------------------------------

/** 4.6 → «4,6»; 4.25 → «4,25» (vegeu formatTreadMm). */
export const formatMm = (value: number | null): string | undefined =>
  value === null ? undefined : formatTreadMm(value)

/** URL efímera per mostrar el JPEG inline del backend; no es desa a sessionStorage. */
export function damageEvidenceUrl(damage: DamageResult): string | undefined {
  const evidence = damage.evidence
  if (!evidence?.image_base64) return undefined
  return `data:${evidence.mime_type};base64,${evidence.image_base64}`
}

/** Traducció d'estat de l'API a estat visual: la de l'Edmon (components/ui/status). */
export const TREAD_TO_VISUAL: Readonly<Record<TreadStatus, VisualStatus>> = TREAD_STATUS_VISUAL

const isActive = (job: AnalysisJob | undefined) => job?.status === 'pending' || job?.status === 'processing'

/** Missatge per a la persona usuària a partir d'un ApiError normalitzat. */
export function errorMessage(error: ApiError | null | undefined): string | null {
  if (!error) return null
  switch (error.code) {
    case 'NETWORK_ERROR':
      return 'Sense connexió amb el servidor. Comprova la xarxa i torna-ho a provar.'
    case 'TIMEOUT':
      return "L'anàlisi ha trigat massa. Torna-ho a provar."
    case 'UNSUPPORTED_MEDIA_TYPE':
      return 'El fitxer no és vàlid per a aquesta anàlisi.'
    case 'INVALID_IMAGE_COUNT':
      return 'Calen les tres fotos del dibuix: interior, centre i exterior.'
    case 'SIDEWALL_CORRECTION_REQUIRED':
      return "No s'han pogut llegir tots els camps del flanc. Completa'ls a mà."
    case 'SIDEWALL_IMAGE_TOO_LARGE':
      return 'La foto és massa gran. Fes-ne una altra o tria una imatge més petita.'
    case 'SIDEWALL_ANALYSIS_UNAVAILABLE':
      return "L'anàlisi del flanc no està disponible ara. Torna-ho a provar o introdueix les dades a mà."
    case 'TREAD_ANALYSIS_FAILED':
      return "No es veu bé la moneda d'1 €. Col·loca-la vertical dins del solc i fes la foto de cara, amb bona llum."
    case 'INVALID_TREAD_IMAGE':
      return "Una de les fotos del dibuix no s'ha pogut obrir. Repeteix-la."
    case 'TREAD_IMAGE_TOO_LARGE':
      return 'Una de les fotos del dibuix és massa gran. Fes-ne una altra o tria una imatge més petita.'
    case 'UNSUPPORTED_DAMAGE_VIDEO_TYPE':
      return 'El format del vídeo no és compatible. Grava o selecciona un vídeo MP4, MOV o WebM.'
    case 'DAMAGE_VIDEO_TOO_LARGE':
      return 'El vídeo és massa gran. Grava una volta més curta o amb menys resolució.'
    case 'DAMAGE_ANALYSIS_UNAVAILABLE':
      return "L'anàlisi de danys no està disponible ara. Torna-ho a provar o documenta'ls manualment."
    default:
      return "No s'ha pogut analitzar. Torna-ho a provar o introdueix les dades a mà."
  }
}

// --- Profunditat ----------------------------------------------------------------

const ZONE_FIELDS: Record<TreadZoneId, TreadZone> = {
  interior: 'inner_mm',
  centre: 'center_mm',
  exterior: 'outer_mm',
}

/**
 * Zones del dibuix. L'API només retorna l'estat global (el de la zona mínima), així que:
 * - la zona decisiva (la mínima) pren l'estat de l'API quan les dades són de la IA, perquè
 *   el color mai contradigui l'estat de la roda (p. ex. a 4,0 mm, pendent de Q-06);
 * - la resta de zones es coloren amb lib/tread-status a partir del seu valor.
 * Un valor no vàlid es mostra sense color en lloc de fer caure la pantalla.
 */
export function treadZonesVisual(tread: TreadReport, busy: boolean): Record<TreadZoneId, TreadZoneVisual> {
  const zone = (id: TreadZoneId): TreadZoneVisual => {
    const { value } = tread.zones[ZONE_FIELDS[id]]
    if (value === null) return { status: busy ? 'processant' : 'pendent' }
    const status =
      tread.statusSource === 'ai' && tread.status !== null && value === tread.minimum_mm
        ? tread.status
        : tryClassifyTread(value)
    return { status: status ? TREAD_TO_VISUAL[status] : 'pendent', mm: value }
  }
  return { interior: zone('interior'), centre: zone('centre'), exterior: zone('exterior') }
}

// --- Flanc --------------------------------------------------------------------

/** Data aproximada del DOT (setmana ISO de l'any). */
function dotDate(week: number, year: number): Date {
  return new Date(Date.UTC(year, 0, 1 + (week - 1) * 7))
}

/** Antiguitat a partir del DOT, en anys sencers. */
export function formatTireAge(week: number | null, year: number | null, reference = new Date()): string | undefined {
  if (week === null || year === null) return undefined
  const years = Math.floor((reference.getTime() - dotDate(week, year).getTime()) / (365.25 * 24 * 3600 * 1000))
  if (years < 0) return undefined
  if (years < 1) return "< 1 any"
  return years === 1 ? '1 any' : `${years} anys`
}

/** Camps del flanc amb les etiquetes del wireframe (pestanya C de la guia). */
export function sidewallFieldsVisual(sidewall: SidewallReport, reference = new Date()): SidewallFieldVisual[] {
  const f = sidewall.fields
  const manual = (...fields: (keyof SidewallReport['fields'])[]) => fields.some((name) => f[name].source === 'manual')
  const join = (main: string | number | null, extra: string | null) =>
    main === null ? undefined : extra ? `${main} · ${extra}` : String(main)

  return [
    { label: 'Amplada', value: f.width_mm.value === null ? undefined : `${f.width_mm.value} mm`, manual: manual('width_mm') },
    { label: 'Perfil', value: f.aspect_ratio.value === null ? undefined : `${f.aspect_ratio.value} %`, manual: manual('aspect_ratio') },
    { label: 'Construcció', value: f.construction.value ?? undefined, manual: manual('construction') },
    { label: 'Llanta', value: f.rim_inches.value === null ? undefined : `${f.rim_inches.value}″`, manual: manual('rim_inches') },
    {
      label: 'Índex de càrrega',
      value: join(f.load_index.value, f.load_kg.value === null ? null : `${f.load_kg.value} kg`),
      manual: manual('load_index', 'load_kg'),
    },
    {
      label: 'Índex de velocitat',
      value: join(f.speed_index.value, f.speed_kmh.value === null ? null : `${f.speed_kmh.value} km/h`),
      manual: manual('speed_index', 'speed_kmh'),
    },
    {
      label: 'DOT',
      value:
        f.dot_week.value === null || f.dot_year.value === null
          ? undefined
          : `${String(f.dot_week.value).padStart(2, '0')}/${f.dot_year.value}`,
      manual: manual('dot_week', 'dot_year'),
    },
    {
      label: 'Antiguitat',
      value: formatTireAge(f.dot_week.value, f.dot_year.value, reference),
      manual: manual('dot_week', 'dot_year'),
    },
  ]
}

// --- Rodes --------------------------------------------------------------------

export interface WheelView {
  tire: TireReport
  /** Estat del semàfor de la roda, o processant/pendent si encara no n'hi ha. */
  status: VisualStatus
  sidewallJob: AnalysisJob | undefined
  treadJob: AnalysisJob | undefined
  sidewallBusy: boolean
  treadBusy: boolean
  /** Hi ha foto enviada o dada (de la IA o manual) de flanc i de dibuix. */
  captured: boolean
  sidewallCaptured: boolean
  treadCaptured: boolean
  /** Primer error de les anàlisis d'aquesta roda. */
  error: ApiError | null
}

export function useWheelViews(): Record<WheelId, WheelView> {
  const { workshop } = useReportData()
  const jobs = useAnalysisQueue((state) => state.jobs)

  return useMemo(() => {
    const entries = WHEEL_IDS.map((id): [WheelId, WheelView] => {
      const tire = workshop.tires.find((candidate) => candidate.wheel === id)!
      const sidewallJob = jobs[`${id}:sidewall`]
      const treadJob = jobs[`${id}:tread`]
      const sidewallBusy = isActive(sidewallJob)
      const treadBusy = isActive(treadJob)
      const sidewallCorrected = tire.sidewall.source === 'manual' || tire.sidewall.source === 'mixed'
      const treadCorrected = tire.tread.source === 'manual' || tire.tread.source === 'mixed'
      const sidewallError = sidewallJob?.status === 'error' && !sidewallCorrected ? sidewallJob.error : null
      const treadError = treadJob?.status === 'error' && !treadCorrected ? treadJob.error : null
      const treadPartial = !treadCorrected && Object.keys(tire.tread.failedZones).length > 0
      const sidewallCaptured = (Boolean(sidewallJob) || tire.sidewall.source !== 'missing') && !sidewallError
      const treadCaptured = (Boolean(treadJob) || tire.tread.source !== 'missing') && !treadError && !treadPartial
      const status: VisualStatus = tire.tread.status
        ? TREAD_TO_VISUAL[tire.tread.status]
        : sidewallBusy || treadBusy
          ? 'processant'
          : 'pendent'
      return [
        id,
        {
          tire,
          status,
          sidewallJob,
          treadJob,
          sidewallBusy,
          treadBusy,
          captured: sidewallCaptured && treadCaptured,
          sidewallCaptured,
          treadCaptured,
          // Només errors definitius i encara no resolts a mà.
          error: sidewallError ?? treadError,
        },
      ]
    })
    return Object.fromEntries(entries) as Record<WheelId, WheelView>
  }, [workshop, jobs])
}

export const wheelStatuses = (views: Record<WheelId, WheelView>): Record<WheelId, VisualStatus> =>
  Object.fromEntries(WHEEL_IDS.map((id) => [id, views[id].status])) as Record<WheelId, VisualStatus>

/** Següent roda sense capturar seguint `order`, començant després de `after`; null si ja hi són totes. */
export function nextUncapturedWheel(
  views: Record<WheelId, WheelView>,
  order: readonly WheelId[],
  after?: WheelId,
): WheelId | null {
  const start = after ? order.indexOf(after) + 1 : 0
  const rotated = [...order.slice(start), ...order.slice(0, start)]
  return rotated.find((id) => id !== after && !views[id].captured) ?? null
}

// --- Danys --------------------------------------------------------------------

// Zona i tipus: lib/damage-zones.ts (claus del mock i text lliure de l'anàlisi real).

const SEVERITY_LABELS: Record<DamageResult['severity'], string> = {
  low: 'Lleu',
  medium: 'Moderat',
  high: 'Greu',
}

export interface DamageView {
  damage: DamageResult
  number: number
  marker: DamageMarkerVisual | null
  zoneLabel: string
  typeLabel: string
  severityLabel: string
  /** «IA», «IA · simulat»… */
  origin: string
  review: DamageReview | undefined
}

/** Etiquetes i marcador d'un dany. `number` és la posició a la llista (1, 2, 3…), la mateixa a tot arreu. */
export function describeDamage(
  damage: DamageResult,
  number: number,
): Pick<DamageView, 'damage' | 'number' | 'marker' | 'zoneLabel' | 'typeLabel' | 'severityLabel'> {
  const zone = resolveDamageZone(damage.location)
  return {
    damage,
    number,
    marker: zone ? { id: damage.id, number, x: zone.x, y: zone.y } : null,
    zoneLabel: damageZoneLabel(damage.location),
    typeLabel: damageTypeLabel(damage.damage_type),
    severityLabel: SEVERITY_LABELS[damage.severity],
  }
}

export interface DamagesView {
  items: DamageView[]
  markers: DamageMarkerVisual[]
  job: AnalysisJob | undefined
  busy: boolean
  analyzed: boolean
}

export function useDamagesView(): DamagesView {
  const { workshop } = useReportData()
  const review = useInspectionStore((state) => state.damageReview)
  const job = useAnalysisQueue((state) => state.jobs.damages)

  return useMemo(() => {
    const origin = workshop.damages.mock ? 'IA · simulat' : 'IA'
    const items = workshop.damages.items.map(
      (damage, index): DamageView => ({ ...describeDamage(damage, index + 1), origin, review: review[damage.id] }),
    )
    return {
      items,
      markers: items.flatMap((item) => (item.marker ? [item.marker] : [])),
      job,
      busy: isActive(job),
      analyzed: workshop.damages.analyzed,
    }
  }, [workshop, review, job])
}

// --- Informe ------------------------------------------------------------------

const percent = (value: number | null) => (value === null ? undefined : `${Math.round(value * 100)} %`)

/**
 * Confiança calibrada, o null. Amb un algoritme real (mock: false), `confidence: 0.0` vol dir
 * «encara sense calibrar» (docs/api.md): no és una confiança del 0 % i no s'ha de mostrar com a tal.
 */
export function calibratedConfidence(value: number | null | undefined, mock: boolean): number | null {
  if (value === null || value === undefined) return null
  return !mock && value === 0 ? null : value
}

/** Text de confiança per a la fitxa del taller: percentatge, «Sense calibrar» o undefined. */
export function confidenceText(value: number | null | undefined, mock: boolean): string | undefined {
  if (value === null || value === undefined) return undefined
  return calibratedConfidence(value, mock) === null ? 'Sense calibrar' : percent(value)
}

/** Origen conjunt de flanc i dibuix d'una roda. */
function tireSource(tire: TireReport): DataSource | undefined {
  const sources = [tire.sidewall.source, tire.tread.source].filter((source) => source !== 'missing')
  if (sources.length === 0) return undefined
  if (sources.every((source) => source === 'ai')) return 'auto'
  if (sources.every((source) => source === 'manual')) return 'manual'
  return 'mixed'
}

/** Valors finals (IA o corregits) d'una roda, amb la forma parcial que accepta CustomerReport. */
function reportTireData(tire: TireReport): ReportTireData | undefined {
  const sidewall = Object.fromEntries(
    Object.entries(tire.sidewall.fields)
      .filter(([, field]) => field.value !== null)
      .map(([name, field]) => [name, field.value]),
  ) as Partial<SidewallResult>
  const z = tire.tread.zones
  const tread: Partial<TreadResult> = {
    inner_mm: z.inner_mm.value ?? undefined,
    center_mm: z.center_mm.value ?? undefined,
    outer_mm: z.outer_mm.value ?? undefined,
    minimum_mm: tire.tread.minimum_mm ?? undefined,
    status: tire.tread.status ?? undefined,
    // La confiança només té sentit si tot el dibuix és de la IA.
    confidence:
      tire.tread.source === 'ai' ? (calibratedConfidence(tire.tread.aiConfidence, tire.tread.mock) ?? undefined) : undefined,
  }
  const hasSidewall = Object.keys(sidewall).length > 0
  const hasTread = Object.values(tread).some((value) => value !== undefined)
  if (!hasSidewall && !hasTread) return undefined
  return { sidewall: hasSidewall ? sidewall : undefined, tread: hasTread ? tread : undefined }
}

/** Props de CustomerReport (Edmon) a partir de les dades de l'informe. No s'hi inventa cap valor. */
export function customerReportVisual(data: ReportData): {
  vehicle?: Partial<VehicleResult>
  inspection?: Partial<InspectionMetadata>
  report: ReportResult
  reportMock: boolean
  tires: Record<WheelId, ReportTire>
  damages: ReportDamage[]
} {
  const tires = Object.fromEntries(
    data.tires.map((tire): [WheelId, ReportTire] => {
      const zones = treadZonesVisual(tire.tread, false)
      return [
        tire.wheel,
        {
          status: tire.tread.status ? TREAD_TO_VISUAL[tire.tread.status] : 'pendent',
          tire: reportTireData(tire),
          zoneStatus: { interior: zones.interior.status, centre: zones.centre.status, exterior: zones.exterior.status },
          source: tireSource(tire),
          mock: tire.tread.mock || tire.sidewall.mock,
        },
      ]
    }),
  ) as Record<WheelId, ReportTire>

  return {
    vehicle: data.vehicle
      ? {
          plate: data.vehicle.plate || undefined,
          make: data.vehicle.make || undefined,
          model: data.vehicle.model || undefined,
          // Edmon: quilòmetres del formulari (opcionals)
          mileage_km: data.vehicle.mileage_km,
        }
      : undefined,
    inspection: data.startedAt ? { created_at: data.startedAt } : undefined,
    report: buildReportResult(data),
    // L'informe el compon el frontend; és «simulat» si es basa en algun resultat simulat.
    reportMock: data.usesMockData,
    tires,
    damages: data.damages.items.map((damage, index) => {
      const described = describeDamage(damage, index + 1)
      return {
        number: described.number,
        damage,
        photoUrl: damageEvidenceUrl(damage),
        zoneLabel: described.zoneLabel,
        typeLabel: described.typeLabel,
        source: 'auto' as const,
        mock: data.damages.mock,
      }
    }),
  }
}

export interface WorkshopTireRow {
  wheel: WheelId
  label: string
  status: VisualStatus
  /** «IA», «Calculat (valors a mà)» o «—». */
  statusOrigin: string
  minimum?: string
  zones: { label: string; value?: string; manual: boolean }[]
  sidewall: SidewallFieldVisual[]
  aiConfidence?: string
  mock: boolean
}

export interface WorkshopDamageRow {
  id: string
  number: number
  zone: string
  type: string
  severity: string
  description: string
  confidence: string
  /** «Confirmat» (revisat), «Pendent de verificar» (dubtós segons l'anàlisi) o «Pendent de revisar». */
  review: string
  evidence: string
  /** URL efímera del JPEG retornat per l'anàlisi; no es persisteix. */
  photoUrl?: string
  /** Requadre aproximat del dany al fotograma, per encerclar-lo (DamageEvidence.region). */
  photoRegion?: DamageRegion | null
  evidenceTimestampSeconds?: number
}

/** Estat del dany a la fitxa, amb el vocabulari de la fitxa d'entrada de referència. */
export function damageReviewLabel(confirmed: boolean, certainty: DamageResult['certainty']): string {
  if (confirmed) return 'Confirmat'
  return certainty === 'possible' ? 'Pendent de verificar' : 'Pendent de revisar'
}

export interface WorkshopSheetVisual {
  plate?: string
  make?: string
  model?: string
  missing: string[]
  usesMockData: boolean
  hasManualData: boolean
  tires: WorkshopTireRow[]
  damagesAnalyzed: boolean
  damagesMock: boolean
  discardedCount: number
  damages: WorkshopDamageRow[]
  /** Zones sense cap dany detectat; null si no es pot afirmar (algun dany sense zona reconeguda). */
  undamagedAreas: VehicleArea[] | null
}

/** Dades de la fitxa del taller: tot el detall, amb l'origen de cada valor. */
export function workshopSheetVisual(data: ReportData, reference = new Date()): WorkshopSheetVisual {
  const missing: string[] = []
  if (!data.completeness.vehicleIdentified) missing.push('Matrícula no introduïda')
  const missingTires = data.tires.filter((tire) => !tire.complete)
  if (missingTires.length > 0) missing.push(`Sense resultat complet: ${missingTires.map((tire) => tire.wheel).join(', ')}`)
  if (!data.completeness.damagesAnalyzed) missing.push('Volta de 360° no analitzada')

  const confirmed = new Set(data.damages.confirmedIds)

  return {
    plate: data.vehicle?.plate || undefined,
    make: data.vehicle?.make || undefined,
    model: data.vehicle?.model || undefined,
    missing,
    usesMockData: data.usesMockData,
    hasManualData: data.hasManualData,
    tires: data.tires.map((tire) => ({
      wheel: tire.wheel,
      label: tire.label,
      status: tire.tread.status ? TREAD_TO_VISUAL[tire.tread.status] : 'pendent',
      statusOrigin:
        tire.tread.statusSource === 'ai' ? 'IA' : tire.tread.statusSource === 'computed' ? 'Calculat (valors a mà)' : '—',
      minimum: formatMm(tire.tread.minimum_mm),
      zones: [
        { label: 'Interior', value: formatMm(tire.tread.zones.inner_mm.value), manual: tire.tread.zones.inner_mm.source === 'manual' },
        { label: 'Centre', value: formatMm(tire.tread.zones.center_mm.value), manual: tire.tread.zones.center_mm.source === 'manual' },
        { label: 'Exterior', value: formatMm(tire.tread.zones.outer_mm.value), manual: tire.tread.zones.outer_mm.source === 'manual' },
      ],
      sidewall: sidewallFieldsVisual(tire.sidewall, reference),
      aiConfidence:
        tire.tread.aiConfidence !== null
          ? confidenceText(tire.tread.aiConfidence, tire.tread.mock)
          : confidenceText(tire.sidewall.aiConfidence, tire.sidewall.mock),
      mock: tire.tread.mock || tire.sidewall.mock,
    })),
    damagesAnalyzed: data.damages.analyzed,
    damagesMock: data.damages.mock,
    discardedCount: data.damages.discardedCount,
    damages: data.damages.items.map((damage, index) => {
      const described = describeDamage(damage, index + 1)
      return {
        id: damage.id,
        number: described.number,
        zone: described.zoneLabel,
        type: described.typeLabel,
        severity: described.severityLabel,
        description: damage.description,
        confidence: confidenceText(damage.confidence, data.damages.mock) ?? '—',
        review: damageReviewLabel(confirmed.has(damage.id), damage.certainty),
        photoUrl: damageEvidenceUrl(damage),
        photoRegion: damage.evidence?.region ?? null,
        evidenceTimestampSeconds: damage.evidence?.timestamp_seconds,
        evidence: damage.evidence
          ? `Sí · fotograma ${damage.evidence.timestamp_seconds.toLocaleString('ca-ES')} s`
          : damage.evidence_available
            ? 'Indicada, però no rebuda'
            : 'No',
      }
    }),
    undamagedAreas: data.damages.analyzed ? undamagedAreas(data.damages.items.map((damage) => damage.location)) : null,
  }
}

/**
 * Edmon: anàlisis de rodes amb error que ja s'han corregit a mà (FR-09). La revisió les resta
 * del recompte d'errors: un cop introduïdes les dades, l'error ja no és una feina pendent.
 */
export function correctedAnalysisErrors(
  views: Record<WheelId, Pick<WheelView, 'tire' | 'sidewallJob' | 'treadJob'>>,
): number {
  const corrected = (source: string) => source === 'manual' || source === 'mixed'
  return WHEEL_IDS.reduce((count, id) => {
    const { tire, sidewallJob, treadJob } = views[id]
    return (
      count +
      (sidewallJob?.status === 'error' && corrected(tire.sidewall.source) ? 1 : 0) +
      (treadJob?.status === 'error' && corrected(tire.tread.source) ? 1 : 0)
    )
  }, 0)
}
