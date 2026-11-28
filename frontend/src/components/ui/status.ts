import type { OverallStatus, TreadStatus } from '../../services/api-types'

/**
 * Estats VISUALS (no tipus de negoci). Propietari: Edmon.
 * Convertir una mesura en un d'aquests estats és feina de lib/tread-status.ts (Laia, Q-06);
 * els components només reben l'estat ja calculat per props.
 */
export type VisualStatus =
  | 'pendent'
  | 'processant'
  | 'correcte'
  | 'planificar'
  | 'canviar'
  | 'critic'

export const STATUS_LABEL: Record<VisualStatus, string> = {
  pendent: 'Pendent',
  processant: 'Processant',
  correcte: 'Correcte',
  planificar: 'Planificar',
  canviar: 'Canviar',
  critic: 'Crític',
}

/** Color CSS de cada estat. Mai el groc Rodi. */
export const STATUS_COLOR: Record<VisualStatus, string> = {
  pendent: 'var(--color-pending)',
  processant: 'var(--color-proc)',
  correcte: 'var(--color-ok)',
  planificar: 'var(--color-plan)',
  canviar: 'var(--color-change)',
  critic: 'var(--color-crit)',
}

/**
 * Traducció VISUAL d'estats que el backend ja ha calculat (contracte docs/api.md).
 * No hi ha cap llindar: només es canvia el nom de l'estat pel nom visual.
 */
export const TREAD_STATUS_VISUAL = {
  ok: 'correcte',
  plan: 'planificar',
  replace: 'canviar',
  illegal: 'critic',
} as const satisfies Record<TreadStatus, VisualStatus>

export const OVERALL_STATUS_VISUAL = {
  ok: 'correcte',
  attention: 'planificar',
  urgent: 'critic',
} as const satisfies Record<OverallStatus, VisualStatus>

export const OVERALL_STATUS_LABEL: Record<OverallStatus, string> = {
  ok: 'Tot correcte',
  attention: 'Cal atenció',
  urgent: 'Urgent',
}
