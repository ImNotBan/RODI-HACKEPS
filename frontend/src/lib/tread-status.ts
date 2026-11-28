/**
 * Semàfor de profunditat del dibuix (FR-05), segons la regla de docs/challenge.md:
 *
 *   < 1,6 mm          → illegal  (crític)
 *   1,6 a < 3 mm      → replace  (canviar)
 *   3 a < 4 mm        → plan     (planificar)
 *   ≥ 4 mm            → ok       (correcte)
 *
 * Els valors són els de TreadStatus del contracte (docs/api.md), perquè els resultats de la IA
 * i els introduïts a mà es puguin comparar i mostrar igual.
 *
 * PENDENT (Q-06): a 4,0 mm exactes la regla diu «correcte», però l'exemple del briefing diu
 * «planificar». Mentre RODI no ho confirmi, tot el comportament a 4,0 mm depèn de
 * OK_AT_4MM, l'única constant que cal canviar.
 */

import type { TreadStatus } from '../services/api-types'

/** Q-06. true: 4,0 mm = correcte (regla). false: 4,0 mm = planificar (exemple del briefing). */
export const OK_AT_4MM = true

export const TREAD_THRESHOLDS_MM = {
  /** Mínim legal: per sota, il·legal. */
  legal: 1.6,
  /** Per sota, cal canviar. */
  replace: 3,
  /** Per sota, cal planificar el canvi; vegeu OK_AT_4MM per al valor exacte. */
  ok: 4,
} as const

export interface ClassifyOptions {
  /** Permet provar les dues lectures de Q-06; per defecte, OK_AT_4MM. */
  okAt4mm?: boolean
}

/**
 * Classifica una profunditat en mm. No arrodoneix: 3,999 mm és «planificar».
 * Llança RangeError si el valor no és un número finit ≥ 0.
 */
export function classifyTread(depthMm: number, { okAt4mm = OK_AT_4MM }: ClassifyOptions = {}): TreadStatus {
  if (!Number.isFinite(depthMm) || depthMm < 0) {
    throw new RangeError(`Invalid tread depth: ${depthMm}`)
  }
  const { legal, replace, ok } = TREAD_THRESHOLDS_MM
  if (depthMm < legal) return 'illegal'
  if (depthMm < replace) return 'replace'
  if (depthMm < ok) return 'plan'
  if (depthMm === ok) return okAt4mm ? 'ok' : 'plan'
  return 'ok'
}

export const isValidDepth = (depthMm: number): boolean => Number.isFinite(depthMm) && depthMm >= 0

/**
 * Com classifyTread, però retorna null en lloc de llançar si el valor no és vàlid.
 * És la que s'ha de fer servir en renderitzar dades de l'API: un valor malformat no pot fer caure la pantalla.
 */
export function tryClassifyTread(depthMm: number, options?: ClassifyOptions): TreadStatus | null {
  return isValidDepth(depthMm) ? classifyTread(depthMm, options) : null
}

/** Etiquetes del semàfor per a la UI i l'informe. */
export const TREAD_STATUS_LABELS: Readonly<Record<TreadStatus, string>> = {
  ok: 'Correcte',
  plan: 'Planificar',
  replace: 'Canviar',
  illegal: 'Crític',
}

/** De millor a pitjor; serveix per trobar l'estat més greu d'un vehicle. */
export const TREAD_STATUS_SEVERITY: readonly TreadStatus[] = ['ok', 'plan', 'replace', 'illegal']

/** Retorna l'estat més greu, o null si no n'hi ha cap. */
export function worstTreadStatus(statuses: readonly (TreadStatus | null | undefined)[]): TreadStatus | null {
  let worst: TreadStatus | null = null
  for (const status of statuses) {
    if (!status) continue
    if (worst === null || TREAD_STATUS_SEVERITY.indexOf(status) > TREAD_STATUS_SEVERITY.indexOf(worst)) {
      worst = status
    }
  }
  return worst
}

const MM_FORMAT = new Intl.NumberFormat('ca', { minimumFractionDigits: 1, maximumFractionDigits: 2, useGrouping: false })

/**
 * Profunditat en mm amb coma decimal: 4.6 → «4,6», 4.25 → «4,25».
 * Dos decimals com a màxim perquè l'algoritme calibrat amb la moneda pot retornar centèsimes;
 * arrodonir sempre a un decimal en canviaria el valor mostrat.
 */
export const formatTreadMm = (value: number): string => MM_FORMAT.format(value)
