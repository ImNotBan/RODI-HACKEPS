import { STATUS_COLOR, type VisualStatus } from '../ui/status'
import { StatusBadge } from '../ui/StatusBadge'

export type TreadZoneId = 'interior' | 'centre' | 'exterior'

export interface TreadZoneVisual {
  status: VisualStatus
  /** Valor ja formatat. Sense dada: «—». TODO(contracte): mm del contracte HTTP (docs/api.md). */
  value?: string
}

interface TreadZonesProps {
  zones: Record<TreadZoneId, TreadZoneVisual>
  /** Estat global de la roda (la regla per calcular-lo és pendent; la decideix l'equip). */
  overall?: VisualStatus
  compact?: boolean
}

const ZONES: { id: TreadZoneId; label: string }[] = [
  { id: 'interior', label: 'Interior' },
  { id: 'centre', label: 'Centre' },
  { id: 'exterior', label: 'Exterior' },
]

/** Profunditat del dibuix a les tres zones (FR-03, FR-05). */
export function TreadZones({ zones, overall, compact }: TreadZonesProps) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">Profunditat del dibuix</p>
        {overall && <StatusBadge status={overall} size="sm" />}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {ZONES.map(({ id, label }) => {
          const z = zones[id]
          const color = STATUS_COLOR[z.status]
          return (
            <div key={id} className="min-w-0 overflow-hidden rounded-xl border border-line bg-bg-2">
              <div className="h-1.5" style={{ background: z.status === 'pendent' ? 'var(--color-line-2)' : color }} />
              <div className={compact ? 'p-2' : 'p-2 sm:p-3'}>
                <p className="text-[11px] text-muted">{label}</p>
                <p className={`font-display font-semibold ${compact ? 'text-xl' : 'text-2xl'}`}>
                  {z.value ?? '—'}
                  <span className="ml-1 font-sans text-xs font-normal text-muted">mm</span>
                </p>
                {!compact && (
                  <div className="mt-2">
                    <StatusBadge status={z.status} size="sm" wrap />
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
