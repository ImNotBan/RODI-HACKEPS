/**
 * Fitxa del taller (FR-08): tot el detall de la inspecció i l'origen de cada valor.
 * Propietària: Laia (segons pages/ReportPage). Viu a pages/report perquè components/report és de l'Edmon. Mateix llenguatge visual que CustomerReport (Edmon):
 * document blanc, imprimible (.print-area: styles/index.css n'imprimeix només aquest element),
 * estat sempre amb text i icona.
 *
 * Rep les dades ja preparades (store/selectors · workshopSheetVisual); no coneix cap store.
 */

import { Pencil } from 'lucide-react'
import type { WorkshopSheetVisual } from '../../store/selectors'
import { StatusBadge } from '../../components/ui/StatusBadge'

interface WorkshopSheetProps {
  data: WorkshopSheetVisual
  date: string
}

const Manual = () => <Pencil className="ml-1 inline size-3 text-[#6b7079]" aria-label="Introduït a mà" />

export function WorkshopSheet({ data, date }: WorkshopSheetProps) {
  return (
    <article className="print-area mx-auto w-full max-w-3xl rounded-2xl bg-white p-5 text-[#111] shadow-xl sm:p-8 print:max-w-none print:rounded-none print:shadow-none">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-[#111] pb-4">
        <div>
          <p className="font-display text-sm font-bold tracking-[0.2em]">
            RODI <span className="text-[#8a8f98]">VISION</span>
          </p>
          <h1 className="font-display text-3xl leading-none font-semibold">Fitxa d'entrada al taller</h1>
        </div>
        <dl className="flex flex-wrap gap-5 text-sm">
          {[
            ['Matrícula', data.plate],
            ['Marca', data.make],
            ['Model', data.model],
            ['Data', date],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-[#6b7079]">{label}</dt>
              <dd className={`font-semibold ${label === 'Matrícula' ? 'font-mono tracking-wider' : ''}`}>{value ?? '—'}</dd>
            </div>
          ))}
        </dl>
      </header>

      {data.missing.length > 0 && (
        <section className="mt-5 rounded-xl border-2 border-[#111] p-3">
          <p className="text-xs font-bold tracking-wider uppercase">Inspecció incompleta</p>
          <ul className="mt-1 list-inside list-disc text-sm">
            {data.missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-3 text-xs font-bold tracking-wider text-[#6b7079] uppercase">Pneumàtics</h2>
        <div className="flex flex-col gap-3">
          {data.tires.map((tire) => (
            <div key={tire.wheel} className="break-inside-avoid rounded-xl border border-[#d9dce1] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  <span className="mr-2 font-mono text-sm text-[#6b7079]">{tire.wheel}</span>
                  {tire.label}
                </p>
                <div className="flex items-center gap-2 text-xs text-[#6b7079]">
                  {tire.aiConfidence && <span>Confiança IA {tire.aiConfidence}</span>}
                  {tire.mock && <span className="rounded border border-[#6b7079] px-1">Simulat</span>}
                  <StatusBadge status={tire.status} size="sm" tone="light" />
                </div>
              </div>

              <dl className="mt-3 grid grid-cols-4 gap-1.5 text-center">
                {tire.zones.map((zone) => (
                  <div key={zone.label} className="rounded-lg bg-[#f2f3f5] py-1.5">
                    <dt className="text-[10px] text-[#6b7079]">{zone.label}</dt>
                    <dd className="font-display text-lg font-semibold">
                      {zone.value ?? '—'}
                      <span className="ml-0.5 font-sans text-[10px] font-normal text-[#6b7079]">mm</span>
                      {zone.manual && <Manual />}
                    </dd>
                  </div>
                ))}
                <div className="rounded-lg bg-[#111] py-1.5 text-white">
                  <dt className="text-[10px] text-[#b9bfc8]">Mínim · {tire.statusOrigin}</dt>
                  <dd className="font-display text-lg font-semibold">
                    {tire.minimum ?? '—'}
                    <span className="ml-0.5 font-sans text-[10px] font-normal text-[#b9bfc8]">mm</span>
                  </dd>
                </div>
              </dl>

              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-sm min-[420px]:grid-cols-2">
                {tire.sidewall.map((field) => (
                  <div key={field.label} className="flex min-w-0 justify-between gap-2 border-b border-[#eceef1] py-0.5">
                    <dt className="text-xs text-[#6b7079]">{field.label}</dt>
                    <dd className="font-mono text-xs whitespace-nowrap">
                      {field.value ?? '—'}
                      {field.manual && <Manual />}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-xs font-bold tracking-wider text-[#6b7079] uppercase">
          Danys documentats
          {data.damagesMock && <span className="ml-2 rounded border border-[#6b7079] px-1 font-normal normal-case">Simulat</span>}
        </h2>
        {!data.damagesAnalyzed ? (
          <p className="text-sm text-[#6b7079]">Volta de 360° no analitzada.</p>
        ) : data.damages.length === 0 ? (
          <p className="text-sm text-[#6b7079]">No s'han detectat danys.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-[#6b7079]">
                <tr className="border-b border-[#d9dce1]">
                  <th className="py-1.5 pr-2">#</th>
                  <th className="py-1.5 pr-2">Zona</th>
                  <th className="py-1.5 pr-2">Tipus</th>
                  <th className="py-1.5 pr-2">Gravetat</th>
                  <th className="py-1.5 pr-2">Confiança IA</th>
                  <th className="py-1.5 pr-2">Revisió</th>
                  <th className="py-1.5">Foto</th>
                </tr>
              </thead>
              <tbody>
                {data.damages.map((damage) => (
                  <tr key={damage.id} className="break-inside-avoid border-b border-[#eceef1] align-top">
                    <td className="py-1.5 pr-2 font-semibold">{damage.number}</td>
                    <td className="py-1.5 pr-2">
                      {damage.zone}
                      <span className="block text-xs text-[#6b7079]">{damage.description}</span>
                    </td>
                    <td className="py-1.5 pr-2">{damage.type}</td>
                    <td className="py-1.5 pr-2">{damage.severity}</td>
                    <td className="py-1.5 pr-2">{damage.confidence}</td>
                    <td className="py-1.5 pr-2">{damage.review}</td>
                    <td className="py-1.5 text-xs">{damage.evidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data.discardedCount > 0 && (
          <p className="mt-2 text-xs text-[#6b7079]">
            {data.discardedCount === 1 ? '1 detecció descartada' : `${data.discardedCount} deteccions descartades`} en la revisió.
          </p>
        )}
      </section>

      <footer className="mt-6 border-t border-[#d9dce1] pt-3 text-xs text-[#6b7079]">
        <Pencil className="mr-1 inline size-3" aria-hidden /> Valor introduït o modificat a mà pel recepcionista. La resta prové de
        l'anàlisi automàtica{data.usesMockData ? ', que en aquesta versió és simulada' : ''}.
      </footer>
    </article>
  )
}
