import { StatusBadge } from '../ui/StatusBadge'
import { STATUS_COLOR, STATUS_LABEL, type VisualStatus } from '../ui/status'

/** Resultat global com a segell. Mai en groc de marca: el color és el de l'estat i sempre amb text. */
const STAMP: Partial<Record<VisualStatus, string>> = {
  correcte: 'Correcte',
  planificar: 'Revisar',
  canviar: 'Revisar',
  critic: 'Crític',
}

/**
 * Edmon: segell en tipografia condensada que entra picant (300 ms; sense moviment amb
 * reduced-motion). Sense resultat (pendent o processant), es mostra la insígnia d'estat normal.
 */
export function ResultStamp({ status }: { status: VisualStatus }) {
  const text = STAMP[status]
  if (!text) return <StatusBadge status={status} />
  return (
    <span
      role="img"
      aria-label={`Resultat: ${STATUS_LABEL[status]}`}
      className="animate-stamp inline-block shrink-0 -rotate-6 border-[3px] px-2.5 pt-1 pb-0.5 font-display text-[22px] leading-none font-bold tracking-[0.08em] uppercase"
      style={{ color: STATUS_COLOR[status], borderColor: STATUS_COLOR[status] }}
    >
      {text}
    </span>
  )
}
