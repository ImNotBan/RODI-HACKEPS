import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  /** Missatge d'error visual. La validació és de la Laia (forms/). */
  error?: string
  hint?: ReactNode
  mono?: boolean
  /** Unitat dins del camp, a la dreta (p. ex. «km»). */
  suffix?: string
}

/** Camp de text: etiqueta a sobre, 52 px d'alçada i 16 px de lletra (sense zoom a iOS). */
export function Input({ label, error, hint, mono, suffix, className = '', id, ...rest }: InputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const msgId = `${inputId}-msg`
  return (
    <div className={className}>
      <label htmlFor={inputId} className="mb-1.5 block text-[13px] font-semibold text-fg-2">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? msgId : undefined}
          className={`min-h-[52px] w-full rounded-[var(--radius-control)] border bg-bg-2 px-4 text-base text-fg transition-colors duration-150 placeholder:text-muted/80 focus:ring-2 focus:outline-none ${
            error ? 'border-crit focus:ring-crit/40' : 'border-line-2 focus:border-rodi/70 focus:ring-rodi/20'
          } ${mono ? 'num tracking-[0.12em] uppercase' : ''} ${suffix ? 'pr-12' : ''}`}
          {...rest}
        />
        {suffix && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-4 grid place-items-center text-sm text-muted">
            {suffix}
          </span>
        )}
      </div>
      {(error || hint) && (
        <p id={msgId} className={`mt-1.5 text-xs leading-4 ${error ? 'text-crit' : 'text-muted'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  )
}
