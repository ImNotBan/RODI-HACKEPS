/** Format de presentació (català). Només formata valors que ja existeixen; sense dada, «—». */

// Fins a 2 decimals: l'algoritme de la moneda pot retornar centèsimes (4,25 no s'ha de mostrar com 4,3).
const MM = new Intl.NumberFormat('ca', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
const PCT = new Intl.NumberFormat('ca', { style: 'percent', maximumFractionDigits: 0 })
// Data numèrica («28/11/2026»): cap en una línia a la capçalera de l'informe a 390 px.
const DATE = new Intl.DateTimeFormat('ca', { day: '2-digit', month: '2-digit', year: 'numeric' })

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
