import { CircleAlert, Inbox, LoaderCircle, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

type Tone = 'empty' | 'error' | 'loading'

interface StateMessageProps {
  id?: string
  tabIndex?: number
  tone: Tone
  title: string
  /** Text d'ajuda: què ha passat i què pot fer el recepcionista. */
  children?: ReactNode
  /** Acció opcional (p. ex. «Tornar a provar»). */
  action?: ReactNode
  icon?: LucideIcon
  className?: string
}

const ICON: Record<Tone, LucideIcon> = { empty: Inbox, error: CircleAlert, loading: LoaderCircle }

/**
 * Estat buit, d'error o de càrrega dins d'una targeta o llista.
 * L'error usa el vermell d'alerta de la interfície amb icona i text; mai el groc Rodi.
 */
export function StateMessage({ id, tabIndex, tone, title, children, action, icon, className = '' }: StateMessageProps) {
  const Icon = icon ?? ICON[tone]
  const isError = tone === 'error'
  return (
    <div
      id={id}
      tabIndex={tabIndex}
      role={isError ? 'alert' : tone === 'loading' ? 'status' : undefined}
      className={`flex flex-col gap-3 rounded-[var(--radius-card)] border px-5 py-5 ${
        isError ? 'border-crit/35 bg-bg-2' : 'border-line-2 bg-bg-2/60'
      } ${className}`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`grid size-8 shrink-0 place-items-center rounded-full border ${
            isError ? 'border-crit/40 text-crit' : 'border-line-2 text-fg-2'
          }`}
          aria-hidden
        >
          <Icon className={`size-4 ${tone === 'loading' ? 'animate-spin' : ''}`} />
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className={`text-sm font-semibold ${isError ? 'text-fg' : 'text-fg-2'}`}>{title}</p>
          {children && <div className="mt-0.5 text-xs leading-[18px] text-muted">{children}</div>}
        </div>
      </div>
      {action}
    </div>
  )
}

/** Línies d'esquelet mentre arriba una dada. */
export function SkeletonLines({ lines = 2, className = '' }: { lines?: number; className?: string }) {
  return (
    <div className={`flex flex-col gap-2 ${className}`} aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="skeleton h-3" style={{ width: `${i === lines - 1 ? 60 : 100}%` }} />
      ))}
    </div>
  )
}
