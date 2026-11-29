import { Check, CircleAlert, Info, TriangleAlert, X } from 'lucide-react'
import { create } from 'zustand'

export type ToastTone = 'success' | 'info' | 'warning' | 'error'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastOptions {
  /** Identificador estable: mostrar-lo de nou substitueix l'avís anterior. */
  id?: string
  title?: string
  tone?: ToastTone
  action?: ToastAction
  /** null = no desapareix fins que la persona l'atén o el tanca. */
  durationMs?: number | null
}

export interface ToastItem extends Required<Pick<ToastOptions, 'id' | 'tone'>> {
  message: string
  title?: string
  action?: ToastAction
  durationMs: number | null
}

interface ToastState {
  items: ToastItem[]
  show: (message: string, options?: ToastOptions) => string
  dismiss: (id: string) => void
  clear: () => void
}

const DEFAULT_DURATION_MS = 2_200
const VISIBLE_TOASTS = 3
let nextId = 1
const timers = new Map<string, ReturnType<typeof setTimeout>>()

function clearToastTimer(id: string) {
  clearTimeout(timers.get(id))
  timers.delete(id)
}

/**
 * Cua d'avisos de la interfície. Els errors amb acció es mantenen fins que la persona els atén;
 * la resta desapareixen sols. No es persisteix cap dada ni cap fotografia.
 */
export const useToast = create<ToastState>((set, get) => ({
  items: [],
  show: (message, options = {}) => {
    const id = options.id ?? `toast-${nextId++}`
    const tone = options.tone ?? 'success'
    const durationMs = options.durationMs === undefined
      ? options.action || tone === 'error' || tone === 'warning'
        ? null
        : DEFAULT_DURATION_MS
      : options.durationMs
    const item: ToastItem = { id, message, title: options.title, tone, action: options.action, durationMs }

    clearToastTimer(id)
    set((state) => {
      const index = state.items.findIndex((candidate) => candidate.id === id)
      if (index === -1) return { items: [...state.items, item] }
      const items = [...state.items]
      items[index] = item
      return { items }
    })

    if (durationMs !== null) {
      timers.set(id, setTimeout(() => get().dismiss(id), durationMs))
    }
    return id
  },
  dismiss: (id) => {
    clearToastTimer(id)
    set((state) => ({ items: state.items.filter((item) => item.id !== id) }))
  },
  clear: () => {
    timers.forEach((timer) => clearTimeout(timer))
    timers.clear()
    set({ items: [] })
  },
}))

/** Mostra un avís des de fora de React (p. ex. una resposta de la cua d'anàlisi). */
export const toast = (message: string, options?: ToastOptions) => useToast.getState().show(message, options)

const TONE_STYLE: Record<ToastTone, { border: string; icon: string }> = {
  success: { border: 'border-l-ok', icon: 'text-ok' },
  info: { border: 'border-l-fg-2', icon: 'text-fg-2' },
  warning: { border: 'border-l-change', icon: 'text-change' },
  error: { border: 'border-l-crit', icon: 'text-crit' },
}

const TONE_ICON = { success: Check, info: Info, warning: TriangleAlert, error: CircleAlert } as const

/** Manté el recorregut de teclat quan desapareix el botó que acabava de tenir el focus. */
function focusAfterDismiss() {
  requestAnimationFrame(() => {
    const nextToastControl = document.querySelector<HTMLElement>('[data-toast]:not(.hidden) button')
    const destination = nextToastControl
      ?? document.querySelector<HTMLElement>('[data-page-heading]')
      ?? document.querySelector<HTMLElement>('[data-page-focus]')
    destination?.focus()
  })
}

/**
 * Avisos sota la capçalera. En mòbil se'n mostra un alhora per no tapar la captura; a partir de
 * `sm`, fins a tres. La resta queden a la cua i apareixen en tancar-ne un. Els errors són alertes
 * assertives i totes les accions es poden usar amb teclat o lector de pantalla.
 */
interface ToastViewportProps {
  items: ToastItem[]
  dismiss: (id: string) => void
}

/** Presentació separada de l'store perquè la semàntica accessible es pugui verificar en proves. */
export function ToastViewport({ items, dismiss }: ToastViewportProps) {
  if (items.length === 0) return null

  return (
    <div
      role="region"
      aria-label="Notificacions"
      className="pointer-events-none sticky z-40 flex w-full flex-col items-center gap-2 px-4 pt-2 sm:px-6"
      style={{ top: 'calc(env(safe-area-inset-top) + 76px)' }}
    >
      {items.slice(0, VISIBLE_TOASTS).map((item, index) => {
        const Icon = TONE_ICON[item.tone]
        const style = TONE_STYLE[item.tone]
        return (
          <section
            key={item.id}
            data-toast
            role={item.tone === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto w-full max-w-lg animate-rise items-start gap-3 border border-l-4 border-line-2 bg-surface-3/95 py-3 pr-2 pl-3 text-sm text-fg shadow-raised backdrop-blur motion-reduce:animate-none ${index === 0 ? 'flex' : 'hidden sm:flex'} ${style.border}`}
          >
            <Icon className={`mt-0.5 size-4 shrink-0 ${style.icon}`} aria-hidden />
            <div className="min-w-0 flex-1">
              {item.title && <p className="font-semibold leading-5">{item.title}</p>}
              <p className={`${item.title ? 'mt-0.5 text-xs leading-[18px] text-muted' : 'font-medium leading-5'}`}>
                {item.message}
              </p>
              {item.action && (
                <button
                  type="button"
                  className="pressable mt-2 min-h-11 rounded-[var(--radius-control)] border border-line-2 px-3 text-xs font-semibold text-fg"
                  onClick={() => {
                    dismiss(item.id)
                    item.action?.onClick()
                    focusAfterDismiss()
                  }}
                >
                  {item.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              className="pressable grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-fg"
              aria-label={item.title ? `Tancar l'avís: ${item.title}` : "Tancar l'avís"}
              onClick={() => {
                dismiss(item.id)
                focusAfterDismiss()
              }}
            >
              <X className="size-4" aria-hidden />
            </button>
          </section>
        )
      })}
      {items.length > 1 && (
        <p role="status" className="pointer-events-none text-xs font-semibold text-muted sm:hidden">
          {`1 de ${items.length} avisos · ${items.length - 1} més ${items.length === 2 ? 'pendent' : 'pendents'}`}
        </p>
      )}
      {items.length > VISIBLE_TOASTS && (
        <p role="status" className="pointer-events-none hidden text-xs font-semibold text-muted sm:block">
          {`${VISIBLE_TOASTS} de ${items.length} avisos visibles`}
        </p>
      )}
    </div>
  )
}

export function Toaster() {
  const items = useToast((state) => state.items)
  const dismiss = useToast((state) => state.dismiss)
  return <ToastViewport items={items} dismiss={dismiss} />
}
