import { useState } from 'react'
import { Sheet } from '../ui/Sheet'
import { DASH } from '../ui/format'
import { formatPlate, isValidPlate, normalizePlate } from '../../lib/plate'
import { useInspectionStore } from '../../store/inspection.store'

/** Matrícula per mostrar: «1234 BCD» si és espanyola; si no, tal com es va escriure. Sense matrícula: null. */
function displayPlate(plate?: string | null): string | null {
  const clean = normalizePlate(plate ?? '')
  if (!clean) return null
  return formatPlate(clean, isValidPlate(clean, 'spanish') ? 'spanish' : 'manual')
}

/** Matrícula amb estil de placa europea: franja blava amb la «E» i tipografia de matrícula. */
export function EuPlate({ plate, size = 'sm' }: { plate?: string | null; size?: 'sm' | 'lg' }) {
  const text = displayPlate(plate) ?? DASH
  const lg = size === 'lg'
  return (
    <span
      className={`inline-flex items-stretch overflow-hidden rounded-[4px] border border-[#1a1a1a]/70 bg-[#f4f4f2] text-[#111] ${
        lg ? 'h-11' : 'h-7'
      }`}
    >
      {/* Franja de la UE: blau i la lletra del país; les estrelles s'insinuen amb un cercle de punts */}
      <span aria-hidden className={`flex flex-col items-center justify-between bg-[#003399] text-white ${lg ? 'w-6 py-1' : 'w-4 py-0.5'}`}>
        <svg viewBox="0 0 10 10" className={lg ? 'size-3.5' : 'size-2.5'} fill="#ffcc00">
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2
            return <circle key={i} cx={5 + Math.cos(a) * 3.6} cy={5 + Math.sin(a) * 3.6} r={0.7} />
          })}
        </svg>
        <span className={`font-bold ${lg ? 'text-[11px]' : 'text-[8px]'} leading-none`}>E</span>
      </span>
      <span className={`num grid place-items-center font-bold tracking-[0.08em] ${lg ? 'px-3 text-[22px]' : 'px-1.5 text-[13px]'}`}>{text}</span>
    </span>
  )
}

const DATE_TIME = new Intl.DateTimeFormat('ca', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/**
 * Xip del vehicle a la capçalera: la matrícula sempre visible. En tocar-lo s'obre la fitxa
 * (matrícula, quilòmetres, vehicle i data i hora d'inici). Només llegeix l'store.
 */
export function VehicleChip() {
  const vehicle = useInspectionStore((s) => s.vehicle)
  const startedAt = useInspectionStore((s) => s.startedAt)
  const [open, setOpen] = useState(false)
  if (startedAt === null) return null
  const started = new Date(startedAt)
  const rows: [string, string][] = [
    ['Vehicle', [vehicle?.make, vehicle?.model].filter(Boolean).join(' ') || DASH],
    ['Quilòmetres', vehicle?.mileage_km != null ? `${vehicle.mileage_km.toLocaleString('ca')} km` : DASH],
    ['Inici de la inspecció', Number.isNaN(started.getTime()) ? DASH : DATE_TIME.format(started)],
  ]
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Fitxa del vehicle: ${displayPlate(vehicle?.plate) ?? 'sense matrícula'}`}
        className="pressable grid min-h-11 place-items-center rounded-lg px-1 max-[429px]:px-0 max-[429px]:[&_.num]:px-1 max-[429px]:[&_.num]:text-[11px]"
      >
        <EuPlate plate={vehicle?.plate} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Fitxa del vehicle" size="half">
        <div className="flex flex-col gap-4 pb-2">
          <EuPlate plate={vehicle?.plate} size="lg" />
          <dl>
            {rows.map(([k, v]) => (
              <div key={k} className="flex min-h-12 items-center justify-between gap-4 border-b border-line">
                <dt className="text-sm text-muted">{k}</dt>
                <dd className="num text-[15px] text-fg">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Sheet>
    </>
  )
}
