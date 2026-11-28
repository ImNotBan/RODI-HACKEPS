import { Check } from 'lucide-react'

interface ProgressStepsProps {
  steps: readonly string[]
  /** Índex del pas actual (0-based). -1 = cap pas actiu. */
  current: number
  orientation?: 'horizontal' | 'vertical'
}

/** Indicador de passos de la inspecció. */
export function ProgressSteps({ steps, current, orientation = 'horizontal' }: ProgressStepsProps) {
  if (orientation === 'vertical') {
    return (
      <ol aria-label="Progrés de la inspecció" className="flex flex-col gap-1">
        {steps.map((s, i) => {
          const done = i < current
          const on = i === current
          return (
            <li
              key={s}
              aria-current={on ? 'step' : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${
                on ? 'bg-rodi-dim font-semibold text-fg' : done ? 'text-fg-2' : 'text-muted'
              }`}
            >
              <span
                className={`grid size-5 shrink-0 place-items-center rounded-full border font-mono text-[10px] ${
                  on ? 'border-rodi text-rodi' : done ? 'border-fg-2 bg-fg-2 text-bg' : 'border-line-2'
                }`}
              >
                {done ? <Check className="size-3" aria-hidden /> : i + 1}
              </span>
              {s}
            </li>
          )
        })}
      </ol>
    )
  }

  return (
    <ol
      aria-label="Progrés de la inspecció"
      className="grid gap-1"
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
    >
      {steps.map((s, i) => {
        const done = i < current
        const on = i === current
        return (
          <li key={s} aria-current={on ? 'step' : undefined} className="min-w-0">
            <span
              className={`block h-[3px] rounded-full transition-colors duration-300 ${
                on ? 'bg-rodi' : done ? 'bg-fg-2/70' : 'bg-line-2'
              }`}
            />
            {/* Al mòbil només els segments: el títol de la capçalera ja diu on ets */}
            <span
              className={`mt-1.5 hidden truncate text-center font-display text-[12px] font-medium tracking-wide uppercase sm:block ${
                on ? 'text-fg' : done ? 'text-fg-2' : 'text-muted'
              }`}
            >
              {s}
            </span>
            <span className="sr-only sm:hidden">
              {s}
              {on ? ' (pas actual)' : done ? ' (fet)' : ''}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
