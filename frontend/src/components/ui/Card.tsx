import type { HTMLAttributes } from 'react'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Ressalta la targeta (element actiu) amb el contorn groc Rodi. */
  highlight?: boolean
  heading?: string
}

export function Card({ highlight, heading, className = '', children, ...rest }: CardProps) {
  return (
    <div
      className={`panel rounded-[var(--radius-card)] p-4 ${
        highlight ? '!border-rodi/70 shadow-[inset_0_1px_0_rgb(255_204_0/0.12),0_0_0_1px_rgb(255_204_0/0.08),0_12px_32px_-16px_rgb(0_0_0/0.7)]' : ''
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
