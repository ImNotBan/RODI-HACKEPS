import { useId, type InputHTMLAttributes } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  /** Missatge d'error visual. La validació és de la Laia (forms/). */
  error?: string
  hint?: string
  mono?: boolean
}

export function Input({ label, error, hint, mono, className = '', id, ...rest }: InputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const msgId = `${inputId}-msg`
  return (
    <div className={className}>
      <label htmlFor={inputId} className="label-caps mb-1.5 block !text-fg-2">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? msgId : undefined}
        className={`min-h-12 w-full rounded-[var(--radius-control)] border bg-bg-2 shadow-[inset_0_1px_2px_rgb(0_0_0/0.5)] transition-colors duration-200 px-3.5 text-base text-fg placeholder:text-muted focus:ring-2 focus:outline-none ${
          error ? 'border-crit focus:ring-crit/40' : 'border-line-2 focus:border-rodi/70 focus:ring-rodi/20'
        } ${mono ? 'font-mono tracking-[0.2em] uppercase' : ''}`}
        {...rest}
      />
      {(error || hint) && (
        <p id={msgId} className={`mt-1.5 text-xs ${error ? 'text-crit' : 'text-muted'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  )
}
