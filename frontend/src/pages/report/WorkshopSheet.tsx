/**
 * Fitxa del taller (FR-08): tot el detall de la inspecció i l'origen de cada valor.
 * Propietària: Laia (segons pages/ReportPage). Viu a pages/report perquè components/report és de l'Edmon. Mateix llenguatge visual que CustomerReport (Edmon):
 * document blanc, imprimible (.print-area: styles/index.css n'imprimeix només aquest element),
 * estat sempre amb text i icona.
 *
 * Rep les dades ja preparades (store/selectors · workshopSheetVisual); no coneix cap store.
 */

import { Pencil } from 'lucide-react'
import { joinCatalan } from '../../lib/damage-zones'
import { isValidPlate } from '../../lib/plate'
import type { WorkshopSheetVisual } from '../../store/selectors'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { EvidencePhoto } from './EvidencePhoto'

interface WorkshopSheetProps {
  data: WorkshopSheetVisual
  date: string
}

const Manual = () => <Pencil className="ml-1 inline size-3 text-[var(--report-muted)]" aria-label="Introduït a mà" />

/** Camp per omplir a mà en paper (com a la fitxa d'entrada de referència). */
function BlankField({ label }: { label: string }) {
  return (
    <div className="flex min-w-0 items-end gap-2">
      <dt className="shrink-0 text-xs text-[var(--report-muted)]">{label}</dt>
      <dd className="h-5 min-w-0 flex-1 border-b border-dashed border-[var(--report-line)]" aria-label={`${label}: per omplir`} />
    </div>
  )
}

const STATUS_TONE: Record<string, string> = {
  Confirmat: 'text-[#b3261e] font-semibold',
  'Pendent de verificar': 'text-[#8a6400] font-semibold',
}

/** Conformitat del client, per signar en paper. Comença en una pàgina nova en imprimir. */
function CustomerConformity() {
  const signatureBox = (title: string) => (
    <div className="rounded-lg border border-[var(--report-line)]">
      <p className="border-b border-[var(--report-line)] bg-[var(--report-inset)] px-3 py-1.5 text-sm font-semibold">{title}</p>
      {['Nom i cognoms', 'DNI / NIE', 'Data', 'Signatura'].map((field) => (
        <div key={field} className={`border-b border-[var(--report-line)] px-3 pt-1 last:border-b-0 ${field === 'Signatura' ? 'h-24' : 'h-12'}`}>
          <p className="text-xs text-[var(--report-muted)]">{field}</p>
        </div>
      ))}
    </div>
  )
  return (
    <section className="mt-8 break-before-page border-t border-[var(--report-line)] pt-6 print:mt-0 print:border-t-0 print:pt-0">
      <h2 className="text-lg font-semibold">Conformitat del client</h2>
      <p className="mt-2 text-sm leading-relaxed">
        El client declara haver revisat el vehicle amb el personal de Rodi Motor Services i està conforme amb l'estat descrit
        en aquesta fitxa a l'entrada al taller. Qualsevol dany que no hi consti s'ha d'indicar a les observacions abans de signar.
      </p>
      <ul className="mt-3 flex flex-col gap-2 text-sm">
        {['Conforme amb la fitxa', 'Conforme amb observacions (indicades a sota)'].map((option) => (
          <li key={option} className="flex items-center gap-2">
            <span aria-hidden className="size-4 shrink-0 rounded-[3px] border border-[var(--report-ink)]" />
            {option}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-[var(--report-muted)]">Observacions</p>
      <div aria-hidden className="mt-1 flex flex-col">
        {[0, 1, 2].map((line) => (
          <span key={line} className="h-8 border-b border-[var(--report-line)]" />
        ))}
      </div>
      <div className="mt-5 grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 print:grid-cols-2">
        {signatureBox('Client')}
        {signatureBox('Recepció · Rodi Motor Services')}
      </div>
    </section>
  )
}

export function WorkshopSheet({ data, date }: WorkshopSheetProps) {
  return (
    <article className="report-document print-area mx-auto w-full max-w-3xl rounded-[20px] bg-[var(--report-paper)] p-5 text-[var(--report-ink)] shadow-raised ring-1 ring-white/10 sm:p-8 print:max-w-none print:rounded-none print:shadow-none">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-[var(--report-ink)] pb-4">
        <div>
          <p className="inline-flex items-center gap-2 font-display text-[13px] font-bold tracking-[0.24em]">
            <span aria-hidden className="h-3 w-[3px] rounded-full bg-rodi" />
            <span>
              RODI <span className="text-[var(--report-muted)]">VISION</span>
            </span>
          </p>
          <h1 className="mt-2 font-display text-[38px] leading-none font-semibold">Fitxa d'entrada al taller</h1>
        </div>
        <dl className="flex flex-wrap gap-5 text-sm">
          {[
            // Edmon: indica el format manual (matrícula antiga o estrangera)
            ['Matrícula', data.plate && !isValidPlate(data.plate) ? `${data.plate} (format manual)` : data.plate],
            ['Marca', data.make],
            ['Model', data.model],
            ['Data', date],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-[var(--report-muted)]">{label}</dt>
              <dd className={`font-semibold ${label === 'Matrícula' ? 'font-mono tracking-wider' : ''}`}>{value ?? '—'}</dd>
            </div>
          ))}
        </dl>
      </header>

      <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 text-sm min-[420px]:grid-cols-2">
        {['Color', "Núm. d'ordre", 'Client', 'Centre'].map((label) => (
          <BlankField key={label} label={label} />
        ))}
      </dl>

      {data.missing.length > 0 && (
        <section className="mt-5 rounded-xl border border-[var(--report-line)] p-3">
          <p className="text-xs font-bold tracking-wider uppercase">Inspecció incompleta</p>
          <ul className="mt-1 list-inside list-disc text-sm">
            {data.missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-3 text-xs font-bold tracking-wider text-[var(--report-muted)] uppercase">Pneumàtics</h2>
        <div className="flex flex-col gap-3">
          {data.tires.map((tire) => (
            <div key={tire.wheel} className="break-inside-avoid rounded-xl border border-[var(--report-line)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  <span className="mr-2 font-mono text-sm text-[var(--report-muted)]">{tire.wheel}</span>
                  {tire.label}
                </p>
                <div className="flex items-center gap-2 text-xs text-[var(--report-muted)]">
                  {tire.aiConfidence && <span>Confiança IA {tire.aiConfidence}</span>}
                  {tire.mock && <span className="rounded border border-[#6b7079] px-1">Simulat</span>}
                  <StatusBadge status={tire.status} size="sm" tone="light" />
                </div>
              </div>

              <dl className="mt-3 grid grid-cols-4 gap-1.5 text-center">
                {tire.zones.map((zone) => (
                  <div key={zone.label} className="rounded-lg bg-[var(--report-inset)] py-1.5">
                    <dt className="text-[10px] text-[var(--report-muted)]">{zone.label}</dt>
                    <dd className="font-mono text-lg font-semibold">
                      {zone.value ?? '—'}
                      <span className="ml-0.5 font-sans text-[10px] font-normal text-[var(--report-muted)]">mm</span>
                      {zone.manual && <Manual />}
                    </dd>
                  </div>
                ))}
                <div className="rounded-lg bg-[#111] py-1.5 text-white">
                  <dt className="text-[10px] text-[#b9bfc8]">Mínim · {tire.statusOrigin}</dt>
                  <dd className="font-mono text-lg font-semibold">
                    {tire.minimum ?? '—'}
                    <span className="ml-0.5 font-sans text-[10px] font-normal text-[#b9bfc8]">mm</span>
                  </dd>
                </div>
              </dl>

              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-sm min-[420px]:grid-cols-2">
                {tire.sidewall.map((field) => (
                  <div key={field.label} className="flex min-w-0 justify-between gap-2 border-b border-[var(--report-line)] py-0.5">
                    <dt className="text-xs text-[var(--report-muted)]">{field.label}</dt>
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
        <h2 className="mb-3 text-xs font-bold tracking-wider text-[var(--report-muted)] uppercase">
          Danys documentats
          {data.damagesMock && <span className="ml-2 rounded border border-[#6b7079] px-1 font-normal normal-case">Simulat</span>}
        </h2>
        {!data.damagesAnalyzed ? (
          <p className="text-sm text-[var(--report-muted)]">Volta de 360° no analitzada.</p>
        ) : data.damages.length === 0 ? (
          <p className="text-sm text-[var(--report-muted)]">No s'han detectat danys.</p>
        ) : (
          <div className="workshop-damages">
            <table className="w-full table-fixed text-left text-xs lg:text-sm">
              <thead className="text-xs text-[var(--report-muted)]">
                <tr className="border-b border-[var(--report-line)]">
                  <th className="py-1.5 pr-2">#</th>
                  <th className="py-1.5 pr-2">Zona</th>
                  <th className="py-1.5 pr-2">Tipus</th>
                  <th className="py-1.5 pr-2">Gravetat</th>
                  <th className="py-1.5 pr-2">Confiança IA</th>
                  <th className="py-1.5 pr-2">Estat</th>
                  <th className="py-1.5">Foto</th>
                </tr>
              </thead>
              <tbody>
                {data.damages.map((damage) => (
                  <tr key={damage.id} className="break-inside-avoid border-b border-[var(--report-line)] align-top">
                    <td className="py-1.5 pr-2 font-mono font-semibold">{damage.number}</td>
                    <td className="py-1.5 pr-2">
                      {damage.zone}
                      <span className="block text-xs text-[var(--report-muted)]">{damage.description}</span>
                    </td>
                    <td className="py-1.5 pr-2">{damage.type}</td>
                    <td className="py-1.5 pr-2">{damage.severity}</td>
                    <td className="py-1.5 pr-2">{damage.confidence}</td>
                    <td className={`py-1.5 pr-2 ${STATUS_TONE[damage.review] ?? ''}`}>{damage.review}</td>
                    <td className="py-1.5 text-xs">{damage.evidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.damages.some((damage) => damage.photoUrl) && (
              <div className="mt-4 grid grid-cols-1 gap-3">
                {data.damages.map((damage) =>
                  damage.photoUrl ? (
                    <figure
                      key={`${damage.id}-evidence`}
                      className="flex break-inside-avoid flex-col gap-2 overflow-hidden rounded-xl border border-[var(--report-line)] bg-[var(--report-card)] p-2 sm:flex-row sm:items-start"
                    >
                      <div className="w-full sm:w-[440px] sm:shrink-0">
                        <EvidencePhoto
                          src={damage.photoUrl}
                          region={damage.photoRegion}
                          number={damage.number}
                          alt={`Captura del vídeo del dany ${damage.number}: ${damage.zone}`}
                          withZoom
                        />
                      </div>
                      <figcaption className="min-w-0 flex-1 px-1 pt-1 text-xs text-[var(--report-muted)] sm:pt-0">
                        <span className="font-semibold text-[var(--report-ink)]">
                          Dany {damage.number} · {damage.zone}
                        </span>
                        <span className="mt-1 block text-[13px] leading-snug text-[var(--report-ink)]">{damage.description}</span>
                        <span className="mt-1 block">
                          Estat: <span className={STATUS_TONE[damage.review] ?? 'text-[var(--report-ink)]'}>{damage.review}</span>
                        </span>
                        {damage.photoRegion && <span className="mt-0.5 block">Esquerra: vista general. Dreta: ampliació de la zona.</span>}
                        {damage.evidenceTimestampSeconds !== undefined && (
                          <span className="mt-0.5 block font-mono">
                            Fotograma del vídeo · {damage.evidenceTimestampSeconds.toLocaleString('ca-ES')} s
                          </span>
                        )}
                      </figcaption>
                    </figure>
                  ) : null,
                )}
              </div>
            )}
          </div>
        )}
        {data.damagesAnalyzed && data.undamagedAreas && data.undamagedAreas.length > 0 && (
          <p className="mt-3 text-sm text-[var(--report-muted)]">
            Sense danys detectats a: {joinCatalan(data.undamagedAreas)}.
          </p>
        )}
        {data.discardedCount > 0 && (
          <p className="mt-2 text-xs text-[var(--report-muted)]">
            {data.discardedCount === 1 ? '1 detecció descartada' : `${data.discardedCount} deteccions descartades`} en la revisió.
          </p>
        )}
      </section>

      <footer className="mt-6 border-t border-[var(--report-line)] pt-3 text-xs text-[var(--report-muted)]">
        <Pencil className="mr-1 inline size-3" aria-hidden /> Valor introduït o modificat a mà pel recepcionista. La resta prové de
        l'anàlisi automàtica{data.usesMockData ? ', que en aquesta versió és simulada' : ''}.
      </footer>

      <CustomerConformity />
    </article>
  )
}
