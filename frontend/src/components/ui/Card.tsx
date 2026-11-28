import type { HTMLAttributes } from 'react'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Ressalta la targeta (element actiu) amb el contorn groc Rodi. */
  highlight?: boolean
  heading?: string
}

export function Card({ highlight, heading, className = '', children, ...rest }: CardProps) {
  return (
    <div
      className={`panel rounded-[var(--radius-card)] p-5 ${
        highlight ? '!border-line-2 border-l-2 !border-l-rodi' : ''
      } ${className}`}
      {...rest}
    >
      {heading && (
        <p className="label-caps mb-2.5">{heading}</p>
      )}
      {children}
    </div>
  )
}
