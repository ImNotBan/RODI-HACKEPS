import { ChevronUp } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'

interface ScenePanelProps {
  /** Sempre visible: el que importa d'un cop d'ull (p. ex. la roda següent i el progrés). */
  summary: ReactNode
  /** Detall: al mòbil es desplega; a l'ordinador sempre és visible. */
  children: ReactNode
  /** Nom accessible del panell. */
  label: string
}

/**
 * Panell de vidre fosc sobre l'escena 3D.
 * - Mòbil: full inferior. Plegat mostra el resum; el botó del tirador el desplega.
 * - Ordinador (≥ lg): columna flotant a la dreta, sempre desplegada.
 */
export function ScenePanel({ summary, children, label }: ScenePanelProps) {
  const [open, setOpen] = useState(false)
  const id = useId()

  return (
    <section
      aria-label={label}
      className={`glass-panel absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-[22px] border-x-0 border-b-0 transition-[max-height] duration-300 ease-out lg:inset-x-auto lg:top-4 lg:right-6 lg:bottom-4 lg:max-h-none lg:w-[380px] lg:rounded-[22px] lg:border xl:right-8 ${
        open ? 'max-h-[78%]' : 'max-h-[46%]'
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={id}
        className="group flex min-h-11 w-full shrink-0 flex-col items-center justify-center gap-1 pt-1.5 lg:hidden"
      >
        <span aria-hidden className="h-1 w-10 rounded-full bg-line-2 transition-colors group-hover:bg-muted" />
        <span className="flex items-center gap-1 text-2xs font-semibold tracking-[0.14em] text-muted uppercase">
          {open ? 'Amagar detall' : 'Veure detall'}
          <ChevronUp aria-hidden className={`size-3 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-5 lg:p-5">
        {summary}
        <div id={id} className={`mt-5 flex-col gap-5 ${open ? 'flex' : 'hidden'} lg:flex`}>
          {children}
        </div>
      </div>
    </section>
  )
}
