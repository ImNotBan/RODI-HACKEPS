import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'md' | 'lg'
  icon?: ReactNode
  block?: boolean
}

const VARIANT: Record<Variant, string> = {
  // Groc Rodi: només per a l'acció principal de cada pantalla. Deshabilitat: neutre, mai groc apagat.
  primary:
    'bg-rodi text-rodi-ink shadow-primary hover:brightness-105 active:brightness-95 disabled:bg-surface-3 disabled:text-muted disabled:shadow-none',
  secondary:
    'panel text-fg hover:border-line-2 hover:brightness-110 disabled:text-muted disabled:shadow-none',
  ghost: 'bg-transparent text-fg-2 hover:text-fg hover:bg-surface-2 disabled:text-muted disabled:shadow-none',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  block,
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
      disabled={disabled}
      title={title}
      className={`inline-flex min-w-0 items-center justify-center gap-2 rounded-[var(--radius-control)] font-semibold tracking-[-0.005em] transition-[transform,filter,background-color,border-color,color] duration-200 ease-out select-none enabled:active:scale-[0.98] ${
        `disabled:cursor-not-allowed ${VARIANT[variant]}`
      } ${size === 'lg' ? 'min-h-14 px-5 text-[15px]' : 'min-h-11 px-4 text-sm'} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  )
}
