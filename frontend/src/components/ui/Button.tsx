import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'md' | 'lg'
  icon?: ReactNode
  block?: boolean
  /**
   * Acció encara no connectada: el botó queda deshabilitat, amb aspecte neutre
   * (mai groc) i l'etiqueta «Pendent». TODO(Laia): treure-ho quan hi hagi la lògica.
   */
  pending?: boolean
}

const VARIANT: Record<Variant, string> = {
  // Groc Rodi: només per a l'acció principal de cada pantalla. Deshabilitat: neutre, mai groc apagat.
  primary:
    'bg-rodi text-rodi-ink shadow-primary hover:brightness-105 active:brightness-95 disabled:bg-surface-3 disabled:text-muted disabled:shadow-none',
  secondary:
    'panel text-fg hover:border-line-2 hover:brightness-110 disabled:text-muted disabled:shadow-none',
  ghost: 'bg-transparent text-fg-2 hover:text-fg hover:bg-surface-2 disabled:text-muted disabled:shadow-none',
}

const PENDING = 'cursor-not-allowed border border-dashed border-line-2 bg-transparent text-muted'

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  block,
  pending,
  className = '',
  children,
  type = 'button',
  disabled,
  title,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={pending || disabled}
      title={pending ? (title ?? 'Pendent de connectar') : title}
      className={`inline-flex min-w-0 items-center justify-center gap-2 rounded-[var(--radius-control)] font-semibold tracking-[-0.005em] transition-[transform,filter,background-color,border-color,color] duration-200 ease-out select-none enabled:active:scale-[0.98] ${
        pending ? PENDING : `disabled:cursor-not-allowed ${VARIANT[variant]}`
      } ${size === 'lg' ? 'min-h-14 px-5 text-[15px]' : 'min-h-11 px-4 text-sm'} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {icon}
      {children}
      {pending && (
        <span className="rounded-full border border-line-2 px-1.5 py-px text-2xs font-semibold tracking-wide uppercase">
          Pendent
        </span>
      )}
    </button>
  )
}
