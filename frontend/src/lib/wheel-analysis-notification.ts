import { ROUTES } from '../app/routes'
import type { TreadResult } from '../services/api-types'
import type { TreadZoneKey } from '../services/inspection.service'
import type { AnalysisJob } from '../store/analysis-queue.store'
import { treadFailures, zoneFailures } from './tread-failure'
import { WHEEL_POSITIONS, type WheelId } from './wheel-positions'

export type WheelAnalysisKind = 'sidewall' | 'tread'
export type WheelNoticeAction = 'retry' | 'review'

export interface WheelAnalysisNotice {
  wheel: WheelId
  kind: WheelAnalysisKind
  title: string
  message: string
  zones: TreadZoneKey[]
  action: WheelNoticeAction
  actionLabel: string
  /** Destí de l'acció review. retry reutilitza els fitxers de la cua. */
  href?: string
}

const ZONE_LABEL: Record<TreadZoneKey, string> = {
  inner: 'interior',
  center: 'central',
  outer: 'exterior',
}

const TREAD_FIELD: Record<TreadZoneKey, keyof TreadResult> = {
  inner: 'inner_mm',
  center: 'center_mm',
  outer: 'outer_mm',
}

function naturalList(items: readonly string[]): string {
  if (items.length < 2) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} i ${items.at(-1)}`
}

export function wheelAnalysisTitle(wheel: WheelId): string {
  return `Roda ${wheel} · ${WHEEL_POSITIONS[wheel].label}`
}

export function wheelCaptureHref(wheel: WheelId, kind: WheelAnalysisKind, zone?: TreadZoneKey): string {
  const type = kind === 'sidewall' ? 'flanc' : 'dibuix'
  return `${ROUTES.capture}?roda=${wheel}&tipus=${type}${zone ? `&zona=${zone}` : ''}`
}

function failureMessage(kind: WheelAnalysisKind, zones: readonly TreadZoneKey[], correctionRequired: boolean): string {
  if (kind === 'sidewall') {
    return correctionRequired
      ? "No s'han pogut llegir tots els camps del flanc."
      : "No s'ha pogut completar l'anàlisi del flanc."
  }
  if (zones.length === 1) return `No s'ha pogut llegir la zona ${ZONE_LABEL[zones[0]]} del dibuix.`
  if (zones.length > 1) {
    return `No s'han pogut llegir les zones ${naturalList(zones.map((zone) => ZONE_LABEL[zone]))} del dibuix.`
  }
  return "No s'ha pogut completar l'anàlisi del dibuix."
}

/** Avís d'una feina de roda que ha acabat amb error HTTP o de xarxa. */
export function wheelErrorNotice(job: AnalysisJob, retryable: boolean): WheelAnalysisNotice | null {
  if (job.status !== 'error' || !job.error || job.target.kind === 'damages') return null
  const { wheel, kind } = job.target
  const zones = kind === 'tread'
    ? treadFailures(job.error).flatMap((failure) => (failure.zone ? [failure.zone] : []))
    : []
  const reviewZone = zones[0]
  return {
    wheel,
    kind,
    title: wheelAnalysisTitle(wheel),
    message: failureMessage(kind, zones, job.error.code === 'SIDEWALL_CORRECTION_REQUIRED'),
    zones,
    action: retryable ? 'retry' : 'review',
    actionLabel: retryable
      ? 'Tornar a analitzar'
      : kind === 'tread' && zones.length > 0
        ? zones.length === 1
          ? 'Repetir la foto'
          : 'Repetir les fotos'
        : 'Revisar roda',
    href: retryable ? undefined : wheelCaptureHref(wheel, kind, reviewZone),
  }
}

/**
 * Avís d'un 200 parcial: el backend ha mesurat alguna zona, però failed_zones n'identifica
 * una o més que encara són null. Els valors ja corregits no es tornen a considerar fallits.
 */
export function partialTreadNotice(wheel: WheelId, result: TreadResult | null | undefined): WheelAnalysisNotice | null {
  if (!result) return null
  const zones = zoneFailures(result.failed_zones).flatMap((failure) => {
    if (!failure.zone || result[TREAD_FIELD[failure.zone]] !== null) return []
    return [failure.zone]
  })
  if (zones.length === 0) return null
  return {
    wheel,
    kind: 'tread',
    title: wheelAnalysisTitle(wheel),
    message: failureMessage('tread', zones, false),
    zones,
    action: 'review',
    actionLabel: zones.length === 1 ? 'Repetir la foto' : 'Repetir les fotos',
    href: wheelCaptureHref(wheel, 'tread', zones[0]),
  }
}
