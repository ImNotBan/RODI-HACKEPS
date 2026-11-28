/**
 * Selectors: tradueixen les dades (inspection.store + cua d'anàlisi + lib/report-data) als tipus
 * VISUALS dels components de l'Edmon. És l'única capa que coneix tots dos mons:
 * els components no importen stores, i els stores no coneixen els estats visuals.
 *
 * Substitueix pages/visual-preview.ts a les pàgines connectades.
 */

import { useMemo } from 'react'
import type { TreadZoneId, TreadZoneVisual } from '../components/results/TreadZones'
import type { SidewallFieldVisual } from '../components/results/TireDetailPanel'
import type { VisualStatus } from '../components/ui/status'
import type { DamageMarkerVisual } from '../components/vehicle/types'
import { useReportData } from '../hooks/useReportData'
import type { SidewallReport, TireReport, TreadReport, TreadZone } from '../lib/report-data'
import { tryClassifyTread } from '../lib/tread-status'
import { WHEEL_IDS, type WheelId } from '../lib/wheel-positions'
import type { DamageResult, TreadStatus } from '../services/api-types'
import type { ApiError } from '../services/http/client'
import { useAnalysisQueue, type AnalysisJob } from './analysis-queue.store'
import { useInspectionStore, type DamageReview } from './inspection.store'

// --- Formats ------------------------------------------------------------------

/** 4.6 → «4,6». */
export const formatMm = (value: number | null): string | undefined =>
  value === null ? undefined : value.toFixed(1).replace('.', ',')

export const TREAD_TO_VISUAL: Readonly<Record<TreadStatus, VisualStatus>> = {
  ok: 'correcte',
  plan: 'planificar',
  replace: 'canviar',
  illegal: 'critic',
}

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
      return 'Cal entre una i tres fotos del dibuix.'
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
    return { status: status ? TREAD_TO_VISUAL[status] : 'pendent', value: formatMm(value) }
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
      const sidewallCaptured = Boolean(sidewallJob) || tire.sidewall.source !== 'missing'
      const treadCaptured = Boolean(treadJob) || tire.tread.source !== 'missing'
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
          // Només errors definitius: una feina pendent de reintent automàtic no és un error.
          error:
            (sidewallJob?.status === 'error' ? sidewallJob.error : null) ??
            (treadJob?.status === 'error' ? treadJob.error : null),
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

/**
 * PROVISIONAL fins a lib/vehicle-zones.ts de l'Edmon (taxonomia pendent, Q-09).
 * `location` és text lliure al contracte; aquí només hi ha les zones evidents.
 * Posició a la vista superior en fraccions 0–1 (x: esquerra→dreta del vehicle, y: davant→darrere).
 * Una zona desconeguda no té marcador (només surt a la llista), per no situar-la on no és.
 */
const LOCATIONS: Record<string, { label: string; x: number; y: number }> = {
  front_bumper: { label: 'Para-xocs davanter', x: 0.5, y: 0.04 },
  hood: { label: 'Capó', x: 0.5, y: 0.2 },
  front_left_fender: { label: 'Aleta davantera esquerra', x: 0.12, y: 0.22 },
  front_right_fender: { label: 'Aleta davantera dreta', x: 0.88, y: 0.22 },
  front_left_door: { label: 'Porta davantera esquerra', x: 0.1, y: 0.42 },
  front_right_door: { label: 'Porta davantera dreta', x: 0.9, y: 0.42 },
  roof: { label: 'Sostre', x: 0.5, y: 0.5 },
  rear_left_door: { label: 'Porta posterior esquerra', x: 0.1, y: 0.6 },
  rear_right_door: { label: 'Porta posterior dreta', x: 0.9, y: 0.6 },
  rear_left_fender: { label: 'Aleta posterior esquerra', x: 0.12, y: 0.8 },
  rear_right_fender: { label: 'Aleta posterior dreta', x: 0.88, y: 0.8 },
  trunk: { label: 'Maleter', x: 0.5, y: 0.86 },
  rear_bumper: { label: 'Para-xocs posterior', x: 0.5, y: 0.96 },
}

/** PROVISIONAL (Q-09): traducció dels tipus que coneixem; la resta es mostren tal com arriben. */
const DAMAGE_TYPES: Record<string, string> = {
  scratch: 'Ratllada',
  dent: 'Cop',
  crack: 'Esquerda',
  broken: 'Trencat',
}

const SEVERITY_LABELS: Record<DamageResult['severity'], string> = {
  low: 'Lleu',
  medium: 'Moderat',
  high: 'Greu',
}

const humanize = (text: string) => text.replace(/_/g, ' ').replace(/^./, (first) => first.toUpperCase())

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
    const items = workshop.damages.items.map((damage, index): DamageView => {
      const location = LOCATIONS[damage.location]
      const number = index + 1
      return {
        damage,
        number,
        marker: location ? { id: damage.id, number, x: location.x, y: location.y } : null,
        zoneLabel: location?.label ?? humanize(damage.location),
        typeLabel: DAMAGE_TYPES[damage.damage_type] ?? humanize(damage.damage_type),
        severityLabel: SEVERITY_LABELS[damage.severity],
        origin,
        review: review[damage.id],
      }
    })
    return {
      items,
      markers: items.flatMap((item) => (item.marker ? [item.marker] : [])),
      job,
      busy: isActive(job),
      analyzed: workshop.damages.analyzed,
    }
  }, [workshop, review, job])
}
