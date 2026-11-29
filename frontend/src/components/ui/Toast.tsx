import { Check } from 'lucide-react'
import { create } from 'zustand'

interface ToastState {
  message: string | null
  /** Canvia a cada avís perquè el mateix text es torni a mostrar. */
  key: number
  show: (message: string) => void
  hide: () => void
}

let timer: ReturnType<typeof setTimeout> | undefined

/** Avisos curts d'interfície («Foto guardada», «Valor corregit»). Només UI: no guarda dades. */
export const useToast = create<ToastState>((set) => ({
  message: null,
  key: 0,
  show: (message) => {
    clearTimeout(timer)
    set((s) => ({ message, key: s.key + 1 }))
    timer = setTimeout(() => set({ message: null }), 2200)
  },
  hide: () => set({ message: null }),
}))

/** Mostra un avís des de fora de React (p. ex. un callback). */
export const toast = (message: string) => useToast.getState().show(message)

/**
 * Avís discret a dalt, sota la capçalera. A baix tapava la instrucció de la guia de captura, que és
 * just el que cal llegir després de fer la foto. Es llegeix amb lector de pantalla (role=status).
 */
export function Toaster() {
  const { message, key } = useToast()
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4"
      style={{ top: 'calc(env(safe-area-inset-top) + 76px)' }}
    >
      {message && (
        <p
          key={key}
          role="status"
          // Edmon: rectangle discret amb franja groga de marca a l'esquerra
          className="flex animate-rise items-center gap-2 border border-l-4 border-line-2 border-l-rodi bg-surface-3/95 py-2.5 pr-4 pl-3 text-sm font-medium text-fg shadow-raised backdrop-blur motion-reduce:animate-none"
        >
          <Check className="size-4 text-ok" aria-hidden />
          {message}
        </p>
      )}
    </div>
  )
}
