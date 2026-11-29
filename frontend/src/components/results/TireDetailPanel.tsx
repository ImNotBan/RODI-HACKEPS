import { Pencil } from 'lucide-react'
import type { ReactNode } from 'react'
import { Sheet } from '../ui/Sheet'
import { StatusBadge } from '../ui/StatusBadge'
import type { VisualStatus } from '../ui/status'
import { CountUpMm } from '../ui/CountUp'
import { TreadGauge } from './TreadGauge'

/** Edmon: la xifra arriba després de l'escaneig de la roda al 3D. */
const SCAN_DELAY_MS = 380
import { WHEEL_POSITIONS, type WheelId } from '../../lib/wheel-positions'
import { TreadZones, type TreadZoneId, type TreadZoneVisual } from './TreadZones'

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
  /** Etiquetes del flanc (store/selectors · sidewallFieldsVisual). Camps obligatoris pendents de Q-07. */
  sidewall: readonly SidewallFieldVisual[]
  /** Accions (capturar, introduir a mà, confirmar): les connecta la pàgina. */
  actions?: ReactNode
}

/**
 * Detall d'una roda: full inferior a mitja alçada al mòbil (la roda enfocada al 3D es veu a
 * sobre) i panell lateral a l'ordinador. Una dada protagonista: el dibuix mínim en mm.
 */
export function TireDetailPanel({ open, onClose, wheel, status, zones, sidewall, actions }: TireDetailPanelProps) {
  // El mínim de les tres zones que ja hi ha (cap valor nou): la xifra protagonista.
  const values = Object.values(zones)
    .map((z) => z.mm)
    .filter((v): v is number => v != null)
  const minimum = values.length > 0 ? Math.min(...values) : undefined
  const anyManual = sidewall.some((f) => f.manual)
  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="half"
      title={wheel ? `Roda ${WHEEL_POSITIONS[wheel].label.toLowerCase()}` : '—'}
      aside={
        wheel && (
          <>
            <span className="num rounded-md border border-line-2 px-1.5 py-0.5 text-xs font-bold text-fg-2">{wheel}</span>
            <StatusBadge status={status} />
          </>
        )
      }
      footer={actions}
    >
      <div className="flex flex-col gap-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="label-caps">Dibuix mínim</p>
            <p className="mt-1 flex items-baseline gap-1.5 leading-none">
              <span className={`num text-[52px] font-medium tracking-[-0.045em] ${minimum == null ? 'text-muted' : 'text-fg'}`}>
                {wheel ? <CountUpMm id={`${wheel}-min`} value={minimum} delayMs={SCAN_DELAY_MS} /> : '—'}
              </span>
              <span className="text-base text-muted">mm</span>
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <TreadGauge key={wheel ?? 'none'} value={minimum} delayMs={SCAN_DELAY_MS} className="w-[112px]" />
            <p className="text-right text-xs leading-4 text-muted">
              Mínim legal <span className="num text-fg-2">1,6 mm</span>
            </p>
          </div>
        </div>

        <TreadZones zones={zones} />

        <section aria-labelledby="flanc-dades">
          <div className="mb-1 flex items-center justify-between">
            <p id="flanc-dades" className="label-caps">
              Dades del flanc
            </p>
            {anyManual && (
              <span className="flex items-center gap-1 text-xs text-fg-2">
                <Pencil className="size-3.5" aria-hidden />
                Introduït a mà
              </span>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-6">
            {sidewall.map((f, i) => (
              <div key={f.label} className="flex min-h-11 items-center justify-between gap-2 border-b border-line">
                <dt className={`text-sm ${f.lowConfidence ? 'text-change' : 'text-muted'}`}>{f.label}</dt>
                <dd className="num flex items-center gap-1.5 text-[15px] text-fg">
                  {/* Quan arriba el valor, apareix un a un (la key reinicia l'animació). */}
                  <span
                    key={f.value == null ? 'buit' : 'valor'}
                    className={f.value == null ? 'text-muted' : 'animate-rise motion-reduce:animate-none'}
                    style={f.value == null ? undefined : { animationDelay: `${i * 40}ms` }}
                  >
                    {f.value ?? '—'}
                  </span>
                  {f.manual && <Pencil className="size-3.5 text-fg-2" aria-label="Introduït a mà" />}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </Sheet>
  )
}
