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
