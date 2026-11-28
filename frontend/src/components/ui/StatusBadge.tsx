import {
  CalendarClock,
  CircleCheck,
  CircleDashed,
  LoaderCircle,
  OctagonAlert,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { STATUS_COLOR, STATUS_LABEL, type VisualStatus } from './status'

export const STATUS_ICON: Record<VisualStatus, LucideIcon> = {
  pendent: CircleDashed,
  processant: LoaderCircle,
  correcte: CircleCheck,
  planificar: CalendarClock,
  canviar: TriangleAlert,
  critic: OctagonAlert,
}

interface StatusBadgeProps {
  status: VisualStatus
  /** Text alternatiu; per defecte, el nom de l'estat. El text sempre es mostra. */
  label?: string
  size?: 'sm' | 'md'
  /** 'light' per a fons blancs (informe imprès): text amb contrast i contorn de color. */
  tone?: 'dark' | 'light'
  /** Permet que el text parteixi línia en espais estrets (p. ex. tres zones a 390 px). */
  wrap?: boolean
}

/** Etiqueta d'estat: sempre color + icona + text (mai només color). */
export function StatusBadge({ status, label, size = 'md', tone = 'dark', wrap = false }: StatusBadgeProps) {
  const Icon = STATUS_ICON[status]
  const color = STATUS_COLOR[status]
  const style =
    tone === 'light'
      ? { color: 'var(--report-ink, #111)', borderColor: color, background: 'transparent' }
      : { color: 'var(--color-fg-2)', borderColor: `color-mix(in srgb, ${color} 45%, transparent)`, background: 'transparent' }
  return (
    <span
      className={`inline-flex items-center border font-semibold tracking-[0.01em] ${
        wrap
          ? 'max-w-full min-w-0 flex-wrap gap-x-1 gap-y-0.5 rounded-lg leading-tight'
          : 'shrink-0 gap-1.5 rounded-full whitespace-nowrap'
      } ${size === 'sm' ? (wrap ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-[11px]') : 'px-2.5 py-1 text-xs'}`}
      style={style}
    >
      <Icon
        aria-hidden
        style={{ color }}
        className={`shrink-0 ${size === 'sm' ? 'size-3' : 'size-3.5'} ${status === 'processant' ? 'animate-spin' : ''}`}
      />
      {label ?? STATUS_LABEL[status]}
    </span>
  )
}
