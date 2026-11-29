import { useId, useState, type ReactNode } from 'react'

interface ScenePanelProps {
  /** Sempre visible: el que importa d'un cop d'ull (p. ex. la roda següent i el progrés). */
  summary: ReactNode
  /** Detall: al mòbil es desplega tocant la nansa; a l'ordinador sempre és visible. */
  children?: ReactNode
  /** Nom accessible del panell. */
  label: string
}

/**
 * Panell de vidre sobre l'escena 3D.
 * - Mòbil: full inferior fix. Mostra el resum; si hi ha detall, la nansa el desplega.
 * - Ordinador (≥ lg): columna flotant a la dreta, sempre desplegada.
 */
export function ScenePanel({ summary, children, label }: ScenePanelProps) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const hasDetail = Boolean(children)

  return (
    <section
      aria-label={label}
      className={`glass-panel absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-[var(--radius-sheet)] border-x-0 border-b-0 transition-[max-height] duration-300 ease-out motion-reduce:transition-none lg:inset-x-auto lg:top-4 lg:right-6 lg:bottom-4 lg:max-h-none lg:w-[380px] lg:rounded-[var(--radius-sheet)] lg:border xl:right-8 ${
        open ? 'max-h-[80%]' : 'max-h-[58%]'
      }`}
    >
      {hasDetail ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={id}
          aria-label={open ? 'Amagar el detall' : 'Veure el detall'}
          className="-mb-2.5 grid h-11 w-full shrink-0 place-items-center lg:hidden"
        >
          <span aria-hidden className="h-[5px] w-9 rounded-full bg-line-2" />
        </button>
      ) : (
        <span aria-hidden className="mx-auto mt-2 mb-1 block h-[5px] w-9 shrink-0 rounded-full bg-line-2/60 lg:hidden" />
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-4 sm:px-5 lg:p-5">
        {summary}
        {hasDetail && (
          <div id={id} className={`mt-5 flex-col gap-5 ${open ? 'flex' : 'hidden'} lg:flex`}>
            {children}
          </div>
        )}
      </div>
    </section>
  )
}
