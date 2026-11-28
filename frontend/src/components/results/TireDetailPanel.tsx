import { Pencil } from 'lucide-react'
import type { ReactNode } from 'react'
import { Sheet } from '../ui/Sheet'
import { StatusBadge } from '../ui/StatusBadge'
import type { VisualStatus } from '../ui/status'
import { WHEEL_POSITIONS, type WheelId } from '../../lib/wheel-positions'
import { TreadZones, type TreadZoneId, type TreadZoneVisual } from './TreadZones'
import { EvidencePlaceholder } from './EvidencePlaceholder'

export interface SidewallFieldVisual {
  label: string
  /** Sense dada: «—». */
  value?: string
  /** Valor introduït a mà: l'informe ho indicarà. */
  manual?: boolean
  /** Backend indica baixa confiança (si ho proporciona). */
  lowConfidence?: boolean
}

interface TireDetailPanelProps {
  open: boolean
  onClose: () => void
  wheel: WheelId | null
  status: VisualStatus
  zones: Record<TreadZoneId, TreadZoneVisual>
  /** Etiquetes del flanc. TODO(contracte): camps definitius de FR-01/FR-02 segons docs/api.md. */
  sidewall: readonly SidewallFieldVisual[]
  /** Accions (capturar, introduir a mà, confirmar). TODO(Laia): lògica i formularis. */
  actions?: ReactNode
}

/** Detall d'una roda: full inferior al mòbil, panell lateral a l'ordinador. */
export function TireDetailPanel({ open, onClose, wheel, status, zones, sidewall, actions }: TireDetailPanelProps) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={
        wheel ? (
          <>
            <span className="mr-2 font-mono text-base text-muted">{wheel}</span>
            {WHEEL_POSITIONS[wheel].label}
          </>
        ) : (
          '—'
        )
      }
      aside={<StatusBadge status={status} />}
      footer={actions}
    >
      <div className="flex flex-col gap-5">
        <TreadZones zones={zones} />

        <section>
          <p className="mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">Dades del flanc</p>
          <dl className="grid grid-cols-2 gap-2">
            {sidewall.map((f, i) => (
              <div
                key={f.label}
                className={`min-w-0 rounded-xl border bg-bg-2 px-3 py-2 ${
                  f.lowConfidence ? 'border-change' : 'border-line'
                }`}
              >
                <dt className="truncate text-[11px] text-muted">{f.label}</dt>
                <dd className="flex items-center gap-1.5 font-mono text-sm">
                  {/* Quan arriba el valor, apareix un a un (la key reinicia l'animació). */}
                  <span
                    key={f.value == null ? 'buit' : 'valor'}
                    className={f.value == null ? '' : 'animate-reveal motion-reduce:animate-none'}
                    style={f.value == null ? undefined : { animationDelay: `${i * 60}ms` }}
                  >
                    {f.value ?? '—'}
                  </span>
                  {f.manual && <Pencil className="size-3 text-fg-2" aria-label="Introduït a mà" />}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <p className="mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">Evidència</p>
          <div className="grid grid-cols-2 gap-2">
            <EvidencePlaceholder label="Flanc · sense foto" />
            <EvidencePlaceholder label="Dibuix · sense foto" />
          </div>
        </section>
      </div>
    </Sheet>
  )
}
