import { useEffect, useState } from 'react'
import { TREAD_THRESHOLDS_MM } from '../../lib/tread-status'
import { STATUS_COLOR } from '../ui/status'

/** Escala de l'arc: de 0 a 8 mm (un pneumàtic nou de turisme en té uns 8). */
const MAX_MM = 8
const R = 44
const CX = 52
const CY = 52
const STROKE = 7

/** Punt de l'arc per a un valor en mm (0 a l'esquerra, MAX_MM a la dreta, per dalt). */
function point(mm: number, radius = R) {
  const a = Math.PI * (1 - Math.min(Math.max(mm, 0), MAX_MM) / MAX_MM)
  return [CX + radius * Math.cos(a), CY - radius * Math.sin(a)] as const
}

function arc(from: number, to: number) {
  const [x1, y1] = point(from)
  const [x2, y2] = point(to)
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
}

/** Trams del semàfor amb els mateixos llindars que lib/tread-status (mai groc de marca). */
const SEGMENTS = [
  { from: 0, to: TREAD_THRESHOLDS_MM.legal, color: STATUS_COLOR.critic },
  { from: TREAD_THRESHOLDS_MM.legal, to: 3, color: STATUS_COLOR.canviar },
  { from: 3, to: TREAD_THRESHOLDS_MM.ok, color: STATUS_COLOR.planificar },
  { from: TREAD_THRESHOLDS_MM.ok, to: MAX_MM, color: STATUS_COLOR.correcte },
]

/**
 * Indicador en arc semicircular de la profunditat del dibuix. Decoratiu (aria-hidden): la xifra
 * i l'estat es llegeixen al costat amb text. L'agulla hi arriba en 350 ms després del retard
 * (el de l'escaneig); amb reduced-motion hi és directament.
 */
export function TreadGauge({ value, delayMs = 0, className = '' }: { value: number | null | undefined; delayMs?: number; className?: string }) {
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [shown, setShown] = useState<number | null>(reduced ? (value ?? null) : 0)
  useEffect(() => {
    if (value == null) return setShown(null)
    if (reduced) return setShown(value)
    const id = setTimeout(() => setShown(value), delayMs)
    return () => clearTimeout(id)
  }, [value, delayMs, reduced])

  const angle = shown == null ? -90 : -90 + (180 * Math.min(Math.max(shown, 0), MAX_MM)) / MAX_MM
  return (
    <svg viewBox="0 0 104 60" className={className} aria-hidden>
      {SEGMENTS.map((s) => (
        <path key={s.from} d={arc(s.from + 0.06, s.to - 0.06)} fill="none" stroke={s.color} strokeWidth={STROKE} opacity={0.9} />
      ))}
      {/* Agulla: gira al voltant del centre (0 mm = esquerra) */}
      {shown != null && (
        <g
          style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${CX}px ${CY}px`, transition: reduced ? 'none' : 'transform 350ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        >
          <line x1={CX} y1={CY} x2={CX} y2={CY - R + 2} stroke="var(--color-fg)" strokeWidth={2.5} strokeLinecap="round" />
        </g>
      )}
      <circle cx={CX} cy={CY} r={4} fill="var(--color-fg)" />
      <text x={point(TREAD_THRESHOLDS_MM.legal, R + 10)[0]} y={point(TREAD_THRESHOLDS_MM.legal, R + 10)[1]} fontSize="6.5" fill="var(--color-muted)" textAnchor="middle">1,6</text>
    </svg>
  )
}
