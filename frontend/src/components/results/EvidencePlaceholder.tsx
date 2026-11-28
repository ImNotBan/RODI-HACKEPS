import { ImageOff } from 'lucide-react'

/** Espai per a una foto d'evidència mentre no n'hi ha cap. No carrega cap imatge. */
export function EvidencePlaceholder({ label, className = '' }: { label: string; className?: string }) {
  return (
    <div
      className={`grid min-h-24 place-items-center rounded-xl border border-dashed border-line-2 bg-bg-2 text-center text-xs text-muted ${className}`}
    >
      <span className="flex flex-col items-center gap-1.5">
        <ImageOff className="size-5" aria-hidden />
        {label}
      </span>
    </div>
  )
}
