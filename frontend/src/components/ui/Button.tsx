import { LoaderCircle } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'link'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  /** lg: 52 px (acció principal de la barra inferior); md: 48 px. */
  size?: 'md' | 'lg'
  icon?: ReactNode
  block?: boolean
  /**
   * Acció asíncrona en curs: indicador de càrrega a dins, la mateixa mida i desactivat
   * (evita dobles tocs). El text continua visible perquè es llegeixi què s'està fent.
   */
  loading?: boolean
}

const VARIANT: Record<Variant, string> = {
  // Groc Rodi: només per a l'acció principal de cada pantalla. Deshabilitat: neutre, mai groc apagat.
  primary:
    'bg-rodi text-rodi-ink shadow-primary hover:brightness-105 active:brightness-95 disabled:bg-surface-3 disabled:text-muted disabled:shadow-none',
  secondary: 'panel text-fg hover:border-line-2 disabled:text-muted disabled:shadow-none',
  ghost: 'bg-transparent text-fg-2 hover:text-fg hover:bg-surface-2 disabled:text-muted',
  // Enllaç a sobre del botó principal: només text, amb la mateixa zona de toc
  link: 'bg-transparent text-fg-2 underline-offset-4 hover:text-fg hover:underline disabled:text-muted',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  block,
  loading = false,
  className = '',
  children,
  type = 'button',
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-w-0 items-center justify-center gap-2 rounded-[var(--radius-control)] font-semibold tracking-[-0.005em] transition-[transform,filter,background-color,border-color,color] duration-150 ease-out select-none enabled:active:scale-[0.98] disabled:cursor-not-allowed ${
        VARIANT[variant]
      } ${loading ? 'disabled:!cursor-progress' : ''} ${size === 'lg' ? 'min-h-[52px] px-5 text-base' : 'min-h-12 px-4 text-[15px]'} ${
        block ? 'w-full' : ''
      } ${className}`}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-5 shrink-0 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
}
