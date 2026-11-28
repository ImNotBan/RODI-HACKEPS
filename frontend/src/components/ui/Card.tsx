import type { HTMLAttributes } from 'react'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Ressalta la targeta (element actiu) amb el contorn groc Rodi. */
  highlight?: boolean
  heading?: string
}

export function Card({ highlight, heading, className = '', children, ...rest }: CardProps) {
  return (
    <div
      className={`rounded-[var(--radius-card)] border bg-surface p-4 ${
        highlight ? 'border-rodi' : 'border-line'
      } ${className}`}
      {...rest}
    >
      {heading && (
        <p className="mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">{heading}</p>
      )}
      {children}
    </div>
  )
}
