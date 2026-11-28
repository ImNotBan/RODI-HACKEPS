/**
 * Textos de l'informe (FR-06): recomanació en llenguatge planer i resum per compartir.
 * Funcions pures a partir de ReportData; no inventen dades.
 *
 * Criteris per ser honest:
 * - Només s'afirma «bon estat» si s'han mesurat les quatre rodes.
 * - El mínim legal (1,6 mm) és l'únic llindar que es cita: els altres depenen de Q-06.
 * - El que no s'ha pogut mesurar es diu explícitament.
 * Format i contingut mínim definitius: pendents (Q-08).
 */

import type { ReportData } from './report-data'
import { formatTreadMm, TREAD_STATUS_LABELS } from './tread-status'
import type { OverallStatus, ReportResult, TreadStatus } from '../services/api-types'

/** «a», «a i b», «a, b i c». */
export function joinCa(items: readonly string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} i ${items[items.length - 1]}`
}

/** «la roda davantera esquerra» / «les rodes davantera esquerra i posterior dreta». */
function wheels(labels: readonly string[]): string {
  const lower = labels.map((label) => label.toLowerCase())
  return `${lower.length === 1 ? 'la roda' : 'les rodes'} ${joinCa(lower)}`
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function buildRecommendation(data: ReportData): string {
  return buildRecommendationParts(data).join(' ')
}

/** Frases de la recomanació, de la més urgent a la menys. */
export function buildRecommendationParts(data: ReportData): string[] {
  const withStatus = (status: TreadStatus) =>
    data.tires.filter((tire) => tire.tread.status === status).map((tire) => tire.label)
  const measured = data.tires.filter((tire) => tire.tread.status !== null)
  const unmeasured = data.tires.filter((tire) => tire.tread.status === null).map((tire) => tire.label)

  const parts: string[] = []
  const illegal = withStatus('illegal')
  const replace = withStatus('replace')
  const plan = withStatus('plan')

  if (illegal.length > 0) {
    parts.push(
      `Cal substituir ${wheels(illegal)} abans de circular: la profunditat és inferior al mínim legal d'1,6 mm.`,
    )
  }
  if (replace.length > 0) parts.push(`Recomanem substituir ${wheels(replace)}.`)
  if (plan.length > 0) parts.push(`Convé planificar el canvi de ${wheels(plan)}.`)

  if (measured.length > 0 && illegal.length + replace.length + plan.length === 0) {
    parts.push(unmeasured.length === 0 ? 'Els quatre pneumàtics estan en bon estat.' : 'Els pneumàtics mesurats estan en bon estat.')
  }
  if (unmeasured.length > 0) {
    parts.push(
      measured.length === 0
        ? "No s'ha pogut mesurar cap pneumàtic."
        : `No s'${unmeasured.length === 1 ? 'ha' : 'han'} pogut mesurar ${wheels(unmeasured)}.`,
    )
  }

  if (!data.damages.analyzed) parts.push("No s'ha revisat la carrosseria.")
  else if (data.damages.items.length === 1) parts.push("S'ha documentat 1 dany a la carrosseria.")
  else if (data.damages.items.length > 1) parts.push(`S'han documentat ${data.damages.items.length} danys a la carrosseria.`)
  else parts.push("No s'han detectat danys a la carrosseria.")

  return parts
}

/**
 * Estat global de l'informe. REGLA PROVISIONAL del frontend (Q-08, Q-18): l'API no genera informes.
 * - urgent: alguna roda per sota del mínim legal;
 * - attention: alguna roda per canviar o planificar, o la inspecció de pneumàtics és incompleta;
 * - ok: les quatre rodes mesurades i correctes.
 * Els danys de carrosseria es documenten però no canvien l'estat (no afecten la seguretat de rodar).
 */
export function overallStatus(data: ReportData): OverallStatus {
  const statuses = data.tires.map((tire) => tire.tread.status)
  if (statuses.includes('illegal')) return 'urgent'
  if (statuses.some((status) => status === 'replace' || status === 'plan' || status === null)) return 'attention'
  return 'ok'
}

/**
 * Informe compost al frontend amb la forma de ReportResult del contracte:
 * el resum és la primera frase de la recomanació i la resta són les recomanacions.
 */
export function buildReportResult(data: ReportData): ReportResult {
  const [summary = '', ...recommendations] = buildRecommendationParts(data)
  return { overall_status: overallStatus(data), summary, recommendations }
}

/** Data i hora de l'informe en català; si no hi ha inspecció començada, la data actual. */
export function formatReportDate(iso: string | null, now = new Date()): string {
  const date = iso ? new Date(iso) : now
  return new Intl.DateTimeFormat('ca-ES', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

const mm = (value: number | null) => (value === null ? null : `${formatTreadMm(value)} mm`)

/** Resum en text pla per compartir (Web Share API o porta-retalls). */
export function buildShareText(data: ReportData, recommendation: string, date: string): string {
  const lines = [
    "Rodi Vision · Informe d'inspecció",
    `Matrícula: ${data.vehicle?.plate || '—'} · Data: ${date}`,
    '',
    recommendation,
    '',
    'Pneumàtics:',
    ...data.tires.map((tire) => {
      const status = tire.tread.status ? TREAD_STATUS_LABELS[tire.tread.status] : 'Sense mesura'
      const min = mm(tire.tread.minimum_mm)
      return `- ${capitalize(tire.label)}: ${status}${min ? ` (mínim ${min})` : ''}`
    }),
  ]
  if (data.damages.analyzed) lines.push('', `Danys documentats: ${data.damages.items.length}`)
  const notes = [
    !data.completeness.isComplete && 'Informe incomplet.',
    data.usesMockData && 'Inclou resultats simulats.',
    data.hasManualData && 'Inclou dades introduïdes a mà.',
  ].filter(Boolean)
  if (notes.length > 0) lines.push('', notes.join(' '))
  return lines.join('\n')
}
