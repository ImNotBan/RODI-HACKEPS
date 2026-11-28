import type { ReactNode } from 'react'

interface ScanOverlayProps {
  /** true mentre l'anàlisi de la foto és en curs. */
  active: boolean
  /** La foto (o qualsevol contingut) que s'escaneja. */
  children: ReactNode
  /** Text per a lectors de pantalla mentre s'analitza. */
  label?: string
  className?: string
}

/**
 * Embolcalla la foto d'un pneumàtic i, mentre `active`, hi passa una línia de llum groga Rodi.
 * És només visual: no bloqueja cap acció ni retarda el resultat.
 * Amb prefers-reduced-motion la línia s'amaga i només queda el tint i el contorn.
 *
 * Ús (la Laia el connecta a CapturePage o ReviewPage):
 *   <ScanOverlay active={status === 'processing'}><img … /></ScanOverlay>
 */
export function ScanOverlay({ active, children, label = 'Analitzant la foto…', className = '' }: ScanOverlayProps) {
  return (
    <div className={`relative overflow-hidden ${className}`} aria-busy={active}>
      {children}
      {active && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-rodi/5 ring-1 ring-rodi/40 ring-inset" />
          <div className="absolute inset-x-0 h-0 animate-scan motion-reduce:hidden">
            <div className="h-px w-full bg-rodi shadow-[0_0_12px_3px_var(--color-rodi)]" />
            <div className="-mt-10 h-10 w-full bg-gradient-to-t from-rodi/25 to-transparent" />
          </div>
        </div>
      )}
      {active && (
        <span role="status" className="sr-only">
          {label}
        </span>
      )}
    </div>
  )
}
