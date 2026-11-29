import { CircleAlert, Pencil } from 'lucide-react'
import { STATUS_COLOR, STATUS_LABEL, type VisualStatus } from '../ui/status'
import { STATUS_ICON } from '../ui/StatusBadge'
import { formatMm } from '../ui/format'
import { WHEEL_POSITIONS, type WheelId } from '../../lib/wheel-positions'
import type { WheelView } from '../../store/selectors'

export interface WheelGridItem {
  status: VisualStatus
  /** Dibuix mínim (TreadResult.minimum_mm). Sense dada: «—». */
  mm?: number | null
  manual?: boolean
  /** Almenys un dels resultats de la roda prové de la fixture sintètica. */
  mock?: boolean
  error?: boolean
}

interface WheelGridProps {
  items: Record<WheelId, WheelGridItem>
  selected?: WheelId | null
  /** Roda següent a capturar: es marca amb un punt. */
  next?: WheelId | null
  onSelect: (id: WheelId) => void
}

/** Ordre en planta, amb el davant a dalt: esquerra del cotxe a l'esquerra de la pantalla. */
const LAYOUT: WheelId[] = ['DE', 'DD', 'PE', 'PD']

/**
 * Les quatre rodes en una graella 2×2 que reprodueix la seva posició al cotxe.
 * Cada cel·la: ID, posició, estat (icona + text + color) i dibuix mínim. Toc → detall.
 * Separadors d'1 px en lloc de targetes; la selecció activa és l'única vora groga.
 */
export function WheelGrid({ items, selected = null, next = null, onSelect }: WheelGridProps) {
  return (
    <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] bg-line" aria-label="Rodes">
      {LAYOUT.map((id) => {
        const item = items[id]
        const Icon = item.error ? CircleAlert : STATUS_ICON[item.status]
        const stateLabel = item.error ? "Error d'anàlisi" : STATUS_LABEL[item.status]
        const stateColor = item.error ? STATUS_COLOR.critic : STATUS_COLOR[item.status]
        const isSelected = selected === id
        return (
          <li key={id} className="min-w-0 bg-surface">
            <button
              type="button"
              onClick={() => onSelect(id)}
              aria-pressed={isSelected}
              aria-label={`${WHEEL_POSITIONS[id].label}: ${stateLabel}${
                item.mm != null ? `, ${formatMm(item.mm)} mm` : ''
              }${item.manual ? ', introduït a mà' : ''}${item.mock ? ', dades simulades' : ''}`}
              className={`pressable relative flex min-h-[72px] w-full flex-col justify-between gap-1.5 px-3 py-2.5 text-left outline-offset-[-2px] ${
                isSelected ? 'shadow-[inset_0_0_0_2px_var(--color-rodi)]' : ''
              }`}
            >
              <span className="flex items-start gap-2">
                <span className={`num text-[13px] font-bold ${isSelected ? 'text-rodi' : 'text-fg'}`}>{id}</span>
                <span className="min-w-0 flex-1 text-xs leading-tight text-muted">{WHEEL_POSITIONS[id].label}</span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {item.mock && (
                    <span className="rounded-full border border-line-2 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-muted">
                      Simulat
                    </span>
                  )}
                  {next === id && <span aria-hidden className="size-1.5 rounded-full bg-fg-2" title="Següent" />}
                </span>
              </span>
              <span className="flex items-end justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-fg-2">
                  <Icon
                    aria-hidden
                    className={`size-4 shrink-0 ${item.status === 'processant' ? 'animate-spin' : ''}`}
                    style={{ color: stateColor }}
                  />
                  <span className="truncate">{item.error ? 'Error' : STATUS_LABEL[item.status]}</span>
                </span>
                <span className="num flex shrink-0 items-baseline gap-0.5 text-[17px] leading-none text-fg">
                  {item.manual && <Pencil className="mr-1 size-3 self-center text-fg-2" aria-hidden />}
                  <span className={item.mm == null ? 'text-muted' : ''}>{formatMm(item.mm)}</span>
                  {item.mm != null && <span className="text-[11px] text-muted">mm</span>}
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Dades de la graella a partir de les vistes de roda de l'store (només lectura). */
export function wheelGridItems(
  views: Record<WheelId, Pick<WheelView, 'tire' | 'error'>>,
  statuses: Record<WheelId, VisualStatus>,
): Record<WheelId, WheelGridItem> {
  return Object.fromEntries(
    LAYOUT.map((id) => {
      const { tire, error } = views[id]
      return [
        id,
        {
          status: statuses[id],
          mm: tire.tread.minimum_mm,
          manual: tire.tread.source === 'manual' || tire.sidewall.source === 'manual',
          mock: tire.tread.mock || tire.sidewall.mock,
          // També és error un 200 parcial amb failed_zones, o una reanàlisi fallida que conserva
          // l'últim resultat bo. No s'ha d'amagar perquè encara hi hagi un valor anterior.
          error: error !== null || Object.keys(tire.tread.failedZones).length > 0,
        },
      ]
    }),
  ) as Record<WheelId, WheelGridItem>
}

const SUMMARY_ORDER: VisualStatus[] = ['critic', 'canviar', 'planificar', 'correcte', 'processant', 'pendent']
const SUMMARY_LABEL: Record<VisualStatus, [string, string]> = {
  critic: ['crítica', 'crítiques'],
  canviar: ['per canviar', 'per canviar'],
  planificar: ['per planificar', 'per planificar'],
  correcte: ['correcta', 'correctes'],
  processant: ['analitzant', 'analitzant'],
  pendent: ['pendent', 'pendents'],
}

/** «2 correctes · 1 per planificar · 1 pendent»: recompte de les quatre rodes, el més greu primer. */
export function statusSummary(statuses: Record<WheelId, VisualStatus>): string {
  const counts = new Map<VisualStatus, number>()
  for (const id of LAYOUT) counts.set(statuses[id], (counts.get(statuses[id]) ?? 0) + 1)
  return SUMMARY_ORDER.filter((s) => counts.get(s))
    .map((s) => {
      const n = counts.get(s)!
      return `${n} ${SUMMARY_LABEL[s][n === 1 ? 0 : 1]}`
    })
    .join(' · ')
}

/** Estat més greu de les quatre rodes (per al «Resultat global»). */
export function worstStatus(statuses: Record<WheelId, VisualStatus>): VisualStatus {
  return SUMMARY_ORDER.find((s) => LAYOUT.some((id) => statuses[id] === s)) ?? 'pendent'
}
