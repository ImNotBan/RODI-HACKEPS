import type { HTMLAttributes } from 'react'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Ressalta la targeta (element actiu): vora més clara, sense groc (el groc és per a l'acció). */
  highlight?: boolean
  heading?: string
}

export function Card({ highlight, heading, className = '', children, ...rest }: CardProps) {
  return (
    <div
      className={`panel rounded-[var(--radius-card)] p-4 sm:p-5 ${highlight ? '!border-line-2 !bg-surface-2' : ''} ${className}`}
      {...rest}
    >
      {heading && (
        <p className="label-caps mb-3">{heading}</p>
      )}
      {children}
    </div>
  )
}
