import { STATUS_COLOR, STATUS_LABEL } from '../ui/status'
import { StatusBadge } from '../ui/StatusBadge'
import { WHEEL_POSITIONS, type WheelId } from '../../lib/wheel-positions'
import type { VehicleViewerProps } from './types'

/**
 * Vista superior SVG del vehicle (el davant és a dalt).
 * Alternativa del 3D amb la mateixa API (VehicleViewerProps).
 */

const VB_W = 120
const VB_H = 220
const WHEEL_W = 13
const WHEEL_H = 36

/** Posició de cada roda dins del viewBox. */
const WHEEL_GEOMETRY: Record<WheelId, { x: number; y: number; side: 'left' | 'right' }> = {
  DE: { x: 12, y: 38, side: 'left' },
  DD: { x: 95, y: 38, side: 'right' },
  PE: { x: 12, y: 146, side: 'left' },
  PD: { x: 95, y: 146, side: 'right' },
}

const centerY = (id: WheelId) => ((WHEEL_GEOMETRY[id].y + WHEEL_H / 2) / VB_H) * 100

export function Vehicle2D({
  wheels,
  damages = [],
  selectedWheel = null,
  selectedDamage = null,
  onSelectWheel,
  onSelectDamage,
  showOrbit = false,
  showLabels = true,
  className = '',
}: VehicleViewerProps) {
  const ids = Object.keys(WHEEL_GEOMETRY) as WheelId[]

  const label = (id: WheelId) => {
    const g = WHEEL_GEOMETRY[id]
    const selected = selectedWheel === id
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectWheel?.(id)}
        aria-label={`${WHEEL_POSITIONS[id].label}: ${STATUS_LABEL[wheels[id]]}`}
        aria-pressed={selected}
        className={`absolute flex -translate-y-1/2 flex-col gap-1 rounded-lg p-1 ${
          g.side === 'left' ? 'right-0 items-end text-right' : 'left-0 items-start text-left'
        } ${selected ? 'bg-rodi-dim' : ''}`}
        style={{ top: `${centerY(id)}%` }}
      >
        <span className={`font-mono text-xs font-bold ${selected ? 'text-rodi' : 'text-fg'}`}>{id}</span>
        <StatusBadge status={wheels[id]} size="sm" />
      </button>
    )
  }

  return (
    <div className={`flex h-full w-full items-stretch justify-center gap-2 ${className}`}>
      {showLabels && <div className="relative w-[88px] shrink-0">{ids.filter((i) => WHEEL_GEOMETRY[i].side === 'left').map(label)}</div>}

      <svg
        viewBox={showOrbit ? `-6 -6 ${VB_W + 12} ${VB_H + 12}` : `0 0 ${VB_W} ${VB_H}`}
        className="h-full max-w-full shrink"
        style={{ aspectRatio: showOrbit ? `${VB_W + 12} / ${VB_H + 12}` : `${VB_W} / ${VB_H}` }}
        role="group"
        aria-label="Vista superior del vehicle"
      >
        {showOrbit && (
          <g aria-hidden>
            <ellipse cx={60} cy={110} rx={63} ry={114} fill="none" stroke="var(--color-fg-2)" strokeWidth={1} strokeDasharray="3 4" opacity={0.7} />
            {/* La volta comença on acaba l'última roda (DD) i gira en sentit antihorari */}
            <circle cx={118} cy={70} r={3.5} fill="var(--color-fg)" />
            <path d="M118 62 l-3 5 h6 z" fill="var(--color-fg)" />
          </g>
        )}

        {/* Carrosseria */}
        <g aria-hidden>
          <path
            d="M60 6 C84 6 96 14 97 34 L98 186 C97 206 84 214 60 214 C36 214 23 206 22 186 L23 34 C24 14 36 6 60 6 Z"
            fill="var(--color-surface-3)"
            stroke="var(--color-line-2)"
            strokeWidth={1.2}
          />
          <path d="M40 22 Q60 15 80 22" fill="none" stroke="var(--color-line-2)" strokeWidth={1} />
          <path d="M33 70 Q60 58 87 70 L83 93 Q60 87 37 93 Z" fill="var(--color-bg-2)" stroke="var(--color-line-2)" strokeWidth={0.8} />
          <rect x={37} y={97} width={46} height={52} rx={7} fill="var(--color-surface-2)" stroke="var(--color-line)" strokeWidth={0.8} />
          <path d="M37 153 Q60 159 83 153 L87 173 Q60 183 33 173 Z" fill="var(--color-bg-2)" stroke="var(--color-line-2)" strokeWidth={0.8} />
          <ellipse cx={19} cy={82} rx={4} ry={2.5} fill="var(--color-surface-3)" stroke="var(--color-line-2)" strokeWidth={0.8} />
          <ellipse cx={101} cy={82} rx={4} ry={2.5} fill="var(--color-surface-3)" stroke="var(--color-line-2)" strokeWidth={0.8} />
          <rect x={30} y={10} width={14} height={3} rx={1.5} fill="var(--color-fg-2)" opacity={0.6} />
          <rect x={76} y={10} width={14} height={3} rx={1.5} fill="var(--color-fg-2)" opacity={0.6} />
          <rect x={30} y={207} width={14} height={3} rx={1.5} fill="var(--color-muted)" opacity={0.6} />
          <rect x={76} y={207} width={14} height={3} rx={1.5} fill="var(--color-muted)" opacity={0.6} />
        </g>

        {/* Rodes */}
        {ids.map((id) => {
          const g = WHEEL_GEOMETRY[id]
          const status = wheels[id]
          const color = STATUS_COLOR[status]
          const selected = selectedWheel === id
          return (
            <g
              key={id}
              role="button"
              tabIndex={0}
              aria-label={`${WHEEL_POSITIONS[id].label}: ${STATUS_LABEL[status]}`}
              aria-pressed={selected}
              onClick={() => onSelectWheel?.(id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectWheel?.(id)
                }
              }}
              className="cursor-pointer outline-none [&:focus-visible>.ring]:opacity-100"
            >
              {/* Zona tocable ampliada */}
              <rect x={g.x - 9} y={g.y - 9} width={WHEEL_W + 18} height={WHEEL_H + 18} fill="transparent" />
              <rect
                className="ring transition-opacity"
                x={g.x - 3.5}
                y={g.y - 3.5}
                width={WHEEL_W + 7}
                height={WHEEL_H + 7}
                rx={6}
                fill="none"
                stroke="var(--color-rodi)"
                strokeWidth={1.8}
                opacity={selected ? 1 : 0}
              />
              <rect
                x={g.x}
                y={g.y}
                width={WHEEL_W}
                height={WHEEL_H}
                rx={4}
                fill={status === 'pendent' ? 'var(--color-surface)' : `color-mix(in srgb, ${color} 80%, black)`}
                stroke={color}
                strokeWidth={1.4}
                strokeDasharray={status === 'pendent' ? '3 2' : undefined}
                className={status === 'processant' ? 'animate-soft-pulse' : undefined}
              />
              {/* Dibuix del pneumàtic */}
              {[8, 14, 20, 26].map((dy) => (
                <line key={dy} x1={g.x + 3} x2={g.x + WHEEL_W - 3} y1={g.y + dy + 1} y2={g.y + dy - 1} stroke="black" strokeOpacity={0.25} strokeWidth={1} />
              ))}
            </g>
          )
        })}

        {/* Marcadors de danys */}
        {damages.map((d) => {
          const cx = d.x * VB_W
          const cy = d.y * VB_H
          const selected = selectedDamage === d.id
          return (
            <g
              key={d.id}
              role="button"
              tabIndex={0}
              aria-label={`Dany ${d.number}`}
              aria-pressed={selected}
              onClick={() => onSelectDamage?.(d.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectDamage?.(d.id)
                }
              }}
              className="cursor-pointer outline-none [&:focus-visible>.ring]:opacity-100"
            >
              <circle cx={cx} cy={cy} r={14} fill="transparent" />
              {/* Anell groc: seleccionat, o focus de teclat */}
              <circle
                className="ring"
                cx={cx}
                cy={cy}
                r={11}
                fill="none"
                stroke="var(--color-rodi)"
                strokeWidth={1.8}
                opacity={selected ? 1 : 0}
              />
              <circle cx={cx} cy={cy} r={8} fill="var(--color-fg)" stroke="var(--color-bg)" strokeWidth={1.5} />
              <text x={cx} y={cy + 3.4} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="var(--color-bg)" fontFamily="var(--font-sans)">
                {d.number}
              </text>
            </g>
          )
        })}
      </svg>

      {showLabels && <div className="relative w-[88px] shrink-0">{ids.filter((i) => WHEEL_GEOMETRY[i].side === 'right').map(label)}</div>}
    </div>
  )
}
