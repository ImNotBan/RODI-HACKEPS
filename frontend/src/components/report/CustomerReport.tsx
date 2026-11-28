import { StatusBadge } from '../ui/StatusBadge'
import type { VisualStatus } from '../ui/status'
import { WHEEL_POSITIONS, type WheelId } from '../../lib/wheel-positions'
import { CAPTURE_ORDER } from '../vehicle/capture-order'
import type { TreadZoneId } from '../results/TreadZones'

export interface ReportTireVisual {
  status: VisualStatus
  /** Valors ja formatats; sense dada: «—». */
  zones?: Partial<Record<TreadZoneId, string>>
  /** Alguna dada d'aquesta roda s'ha introduït a mà. */
  manual?: boolean
}

export interface ReportDamageVisual {
  id: string
  number: number
  zone?: string
  category?: string
  manual?: boolean
}

interface CustomerReportProps {
  plate?: string
  date?: string
  /** Recomanació en llenguatge planer. TODO(Laia): la genera la lògica de l'informe. */
  recommendation?: string
  tires: Record<WheelId, ReportTireVisual>
  damages: readonly ReportDamageVisual[]
}

const ZONE_SHORT: [TreadZoneId, string][] = [
  ['interior', 'Int'],
  ['centre', 'Cen'],
  ['exterior', 'Ext'],
]

/**
 * Plantilla visual de l'informe per al client (FR-06, UX-02).
 * Document clar: primer què ha de fer el client; cada estat en text i icona;
 * es diferencia el que ha detectat la IA del que s'ha introduït a mà.
 * La generació i el PDF són de la Laia.
 */
export function CustomerReport({ plate, date, recommendation, tires, damages }: CustomerReportProps) {
  return (
    <article className="mx-auto w-full max-w-3xl rounded-2xl bg-white p-5 text-[#111] shadow-xl sm:p-8 print:max-w-none print:rounded-none print:shadow-none">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-[#111] pb-4">
        <div>
          <p className="font-display text-sm font-bold tracking-[0.2em]">
            RODI <span className="text-[#8a8f98]">VISION</span>
          </p>
          <h1 className="font-display text-3xl leading-none font-semibold">Estat del vehicle</h1>
        </div>
        <dl className="flex gap-5 text-sm">
          <div>
            <dt className="text-xs text-[#6b7079]">Matrícula</dt>
            <dd className="font-mono font-semibold tracking-wider">{plate ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#6b7079]">Data</dt>
            <dd className="font-semibold">{date ?? '—'}</dd>
          </div>
        </dl>
      </header>

      <section className="mt-5 rounded-xl bg-[#111] p-4 text-white">
        <p className="text-xs font-semibold tracking-wider text-[#b9bfc8] uppercase">Recomanació</p>
        <p className="mt-1 text-lg leading-snug">{recommendation ?? '—'}</p>
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-xs font-bold tracking-wider text-[#6b7079] uppercase">Pneumàtics</h2>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          {CAPTURE_ORDER.map((id) => {
            const t = tires[id]
            return (
              <div key={id} className="rounded-xl border border-[#d9dce1] p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold">
                    {WHEEL_POSITIONS[id].label}
                    {t.manual && <span title="Dada introduïda a mà"> *</span>}
                  </p>
                  <StatusBadge status={t.status} size="sm" tone="light" />
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-1.5 text-center">
                  {ZONE_SHORT.map(([z, l]) => (
                    <div key={z} className="rounded-lg bg-[#f2f3f5] py-1.5">
                      <dt className="text-[10px] text-[#6b7079]">{l}</dt>
                      <dd className="font-display text-lg font-semibold">
                        {t.zones?.[z] ?? '—'}
                        <span className="ml-0.5 font-sans text-[10px] font-normal text-[#6b7079]">mm</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )
          })}
        </div>
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-xs font-bold tracking-wider text-[#6b7079] uppercase">Danys documentats</h2>
        {damages.length === 0 ? (
          <p className="text-sm text-[#6b7079]">—</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {damages.map((d) => (
              <li key={d.id} className="overflow-hidden rounded-xl border border-[#d9dce1]">
                <div className="grid aspect-[4/3] place-items-center bg-[#eceef1] text-xs text-[#8a8f98]">Sense foto</div>
                <div className="p-2 text-sm">
                  <p className="font-semibold">
                    {d.number}. {d.zone ?? '—'}
                    {d.manual && <span title="Afegit a mà"> *</span>}
                  </p>
                  <p className="text-xs text-[#6b7079]">{d.category ?? '—'}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="mt-6 border-t border-[#d9dce1] pt-3 text-xs text-[#6b7079]">
        {/* TODO(Laia): quan hi hagi resultats reals, indicar aquí quines dades venen de l'anàlisi automàtica. */}
        * Dades introduïdes a mà pel recepcionista.
      </footer>
    </article>
  )
}
