/** Format de presentació (català). Només formata valors que ja existeixen; sense dada, «—». */

const MM = new Intl.NumberFormat('ca', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const PCT = new Intl.NumberFormat('ca', { style: 'percent', maximumFractionDigits: 0 })
const DATE = new Intl.DateTimeFormat('ca', { day: 'numeric', month: 'long', year: 'numeric' })

export const DASH = '—'

export const formatMm = (mm?: number | null) => (mm == null || Number.isNaN(mm) ? DASH : MM.format(mm))

/** confidence del contracte (0–1) → «91 %». */
export const formatConfidence = (c?: number | null) => (c == null ? DASH : PCT.format(c))

/** created_at (ISO 8601 a l'exemple del contracte). Si no és una data vàlida, es mostra tal qual. */
export function formatDate(iso?: string | null) {
  if (!iso) return DASH
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : DATE.format(d)
}
