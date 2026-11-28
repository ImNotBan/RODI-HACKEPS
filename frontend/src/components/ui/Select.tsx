import { ChevronDown } from 'lucide-react'
import { useId, type SelectHTMLAttributes } from 'react'

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  /** Opcions: arribaran del contracte (docs/api.md); aquí no se n'inventa cap. TODO(contracte) */
  options: readonly { value: string; label: string }[]
  placeholder?: string
  error?: string
}

export function Select({ label, options, placeholder = '—', error, className = '', id, ...rest }: SelectProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  return (
    <div className={className}>
      <label htmlFor={selectId} className="label-caps mb-1.5 block !text-fg-2">
        {label}
      </label>
      <div className="relative">
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          defaultValue=""
          className={`min-h-12 w-full appearance-none rounded-[var(--radius-control)] border bg-bg-2 shadow-[inset_0_1px_2px_rgb(0_0_0/0.5)] pr-10 pl-3.5 text-base text-fg focus:ring-2 focus:outline-none disabled:text-muted ${
            error ? 'border-crit' : 'border-line-2 focus:border-rodi/70 focus:ring-rodi/20'
          }`}
          {...rest}
        >
          <option value="" disabled>
            {placeholder}
          </option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
        />
      </div>
      {error && <p className="mt-1.5 text-xs text-crit">{error}</p>}
    </div>
  )
}
