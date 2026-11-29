import { X } from 'lucide-react'
import { useEffect, useId, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  /** Sota el títol (p. ex. un StatusBadge). */
  aside?: ReactNode
  children: ReactNode
  footer?: ReactNode
  /**
   * 'half': ocupa com a molt el 62 % de l'alçada i atenua poc el fons, perquè es vegi el que hi
   * ha a sobre (la roda enfocada al 3D). 'full': fins al 90 % (formularis llargs).
   */
  size?: 'half' | 'full'
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Distància (px) o velocitat (px/ms) a partir de la qual deixar anar el full el tanca. */
const CLOSE_DISTANCE = 96
const CLOSE_VELOCITY = 0.55

/**
 * Full inferior al mòbil, panell lateral a l'ordinador (≥ lg).
 * - Es tanca arrossegant-lo cap avall per la nansa o la capçalera, tocant el fons, amb la X o amb Escape.
 * - Diàleg modal: focus inicial dins, Tab no en surt, el focus torna on era i el fons no es desplaça.
 * Les pàgines el connecten a ui.store (openPanel, closePanel = onClose).
 */
export function Sheet({ open, onClose, title, aside, children, footer, size = 'full' }: SheetProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLElement>(null)
  const onCloseRef = useRef(onClose)
  const drag = useRef<{ y: number; t: number; dy: number; v: number } | null>(null)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const panel = panelRef.current
    const previous = document.activeElement as HTMLElement | SVGElement | null

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusables = () =>
      panel ? [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0) : []

    // Focus al panell (no al primer camp): al mòbil no obre el teclat sense que es demani.
    const raf = requestAnimationFrame(() => panel?.focus({ preventScroll: true }))

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCloseRef.current()
        return
      }
      if (e.key !== 'Tab' || !panel) return
      const els = focusables()
      if (els.length === 0) {
        e.preventDefault()
        panel.focus()
        return
      }
      const first = els[0]
      const last = els[els.length - 1]
      const active = document.activeElement
      // El focus inicial és al panell: Shift+Tab des d'allà també ha de tornar a l'últim control
      if (e.shiftKey && (active === first || active === panel || !panel.contains(active))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)

    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      if (panel) panel.style.transform = ''
      previous?.focus?.({ preventScroll: true })
    }
  }, [open])

  // Arrossegar cap avall: el full segueix el dit sense re-renderitzar (transform directe).
  const onPointerDown = (e: ReactPointerEvent) => {
    if (window.matchMedia('(min-width: 1024px)').matches) return
    if ((e.target as HTMLElement).closest('button')) return
    drag.current = { y: e.clientY, t: performance.now(), dy: 0, v: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
    if (panelRef.current) panelRef.current.style.transition = 'none'
  }
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d || !panelRef.current) return
    const now = performance.now()
    const dy = Math.max(0, e.clientY - d.y)
    d.v = (dy - d.dy) / Math.max(1, now - d.t)
    d.t = now
    d.dy = dy
    panelRef.current.style.transform = `translateY(${dy}px)`
  }
  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    const panel = panelRef.current
    if (!d || !panel) return
    panel.style.transition = ''
    if (d.dy > CLOSE_DISTANCE || d.v > CLOSE_VELOCITY) onCloseRef.current()
    panel.style.transform = ''
  }

  const half = size === 'half'

  return (
    <div className={`fixed inset-0 z-40 overflow-hidden ${open ? '' : 'pointer-events-none'}`} inert={!open}>
      <div
        onClick={onClose}
        aria-hidden
        className={`absolute inset-0 transition-opacity duration-200 ${half ? 'bg-black/35' : 'bg-black/60'} ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`sheet-surface absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-xl flex-col rounded-t-[var(--radius-sheet)] border-t border-line-2 shadow-raised transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] outline-none motion-reduce:transition-none lg:inset-y-0 lg:right-0 lg:left-auto lg:max-h-none lg:w-[420px] lg:max-w-none lg:rounded-none lg:border-t-0 lg:border-l ${
          half ? 'max-h-[62dvh]' : 'max-h-[90dvh]'
        } ${open ? 'translate-y-0 lg:translate-x-0' : 'translate-y-full lg:translate-x-full lg:translate-y-0'}`}
      >
        <div
          className="shrink-0 cursor-grab touch-none select-none active:cursor-grabbing lg:cursor-auto"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div aria-hidden className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-line-2 lg:hidden" />
          <header className="flex items-start gap-2 pt-2 pr-2 pb-3 pl-4 lg:pt-4">
            <div className="min-w-0 flex-1 pt-2">
              <h2 id={titleId} className="font-display text-[22px] leading-7 font-semibold">
                {title}
              </h2>
              {aside && <div className="mt-1.5 flex flex-wrap items-center gap-2">{aside}</div>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tancar"
              className="pressable grid size-12 shrink-0 place-items-center rounded-full text-fg-2 hover:text-fg"
            >
              <X className="size-5" aria-hidden />
            </button>
          </header>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {footer && (
          <footer className="border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</footer>
        )}
      </section>
    </div>
  )
}
