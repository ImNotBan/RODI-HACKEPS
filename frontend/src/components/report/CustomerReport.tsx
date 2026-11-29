import { CircleCheck, FlaskConical, ImageOff, Pencil, ScanSearch } from 'lucide-react'
import type { ReactNode } from 'react'
import type {
  DamageResult,
  DamageSeverity,
  InspectionMetadata,
  ReportResult,
  SidewallResult,
  TireResult,
  TreadResult,
  VehicleResult,
} from '../../services/api-types'
import { WHEEL_POSITIONS, type WheelId } from '../../lib/wheel-positions'
import { CAPTURE_ORDER } from '../vehicle/capture-order'
import { StatusBadge } from '../ui/StatusBadge'
import { DASH, formatConfidence, formatDate, formatMm } from '../ui/format'
import {
  OVERALL_STATUS_LABEL,
  OVERALL_STATUS_VISUAL,
  STATUS_COLOR,
  type VisualStatus,
} from '../ui/status'
import { TREAD_ZONES, TreadZones, type TreadZoneId } from '../results/TreadZones'

/**
 * Dades d'una roda per a l'informe. Té la forma de TireResult, però tots els camps són opcionals:
 * una roda pot tenir només el dibuix, o valors introduïts a mà sense confiança (FR-09).
 * El que falta es mostra «—». (Canvi de la Laia, acordat: abans exigia TireResult sencer.)
 */
export interface ReportTireData {
  sidewall?: Partial<SidewallResult>
  tread?: Partial<TreadResult>
  recommendation?: TireResult['recommendation']
}

/** «205/55 R16 91V»: només si hi ha la mida completa; índex de càrrega i velocitat si hi són. */
function tireSize(sw?: Partial<SidewallResult>): string {
  if (sw?.width_mm == null || sw.aspect_ratio == null || !sw.construction || sw.rim_inches == null) return DASH
  const service = sw.load_index != null && sw.speed_index ? ` ${sw.load_index}${sw.speed_index}` : ''
  return `${sw.width_mm}/${sw.aspect_ratio} ${sw.construction}${sw.rim_inches}${service}`
}

/**
 * Origen d'una dada. No és un camp del contracte: el sap l'estat del frontend
 * (resultat de l'API, corregit a mà o introduït a mà quan l'anàlisi falla, FR-09).
 */
export type DataSource = 'auto' | 'manual' | 'mixed'

export interface ReportTire {
  /** Estat global de la roda, ja calculat (regla pendent, Q-06). */
  status: VisualStatus
  /** Resultat (o part) d'aquesta roda. Sense dada: «—». */
  tire?: ReportTireData
  /** Estat de cada zona (lib/tread-status.ts). Sense estat: la zona es pinta neutra. */
  zoneStatus?: Partial<Record<TreadZoneId, VisualStatus>>
  source?: DataSource
  /** `mock` de la resposta d'anàlisi d'on venen les dades. */
  mock?: boolean
}

export interface ReportDamage {
  /** Número del marcador al visor. */
  number: number
  damage: DamageResult
  /** URL efímera construïda amb l'evidència JPEG inline del contracte. */
  photoUrl?: string
  /** Etiquetes en català de location i damage_type (lib/vehicle-zones.ts, Q-09). Si no n'hi ha, es mostra el valor del contracte. */
  zoneLabel?: string
  typeLabel?: string
  source?: Exclude<DataSource, 'mixed'>
  mock?: boolean
}

interface CustomerReportProps {
  /** Parcial: el formulari de recepció només recull matrícula, marca i model (Laia). */
  vehicle?: Partial<VehicleResult>
  /** Parcial: no hi ha endpoint per crear inspeccions (docs/api.md), només hi ha created_at local. */
  inspection?: Partial<InspectionMetadata>
  /** Recomanació i resum (ReportResult). Sense informe: «—». */
  report?: ReportResult
  reportMock?: boolean
  tires: Record<WheelId, ReportTire>
  damages: readonly ReportDamage[]
}

/** Ordre de la graella de rodes: davant (esquerra, dreta) i darrere (esquerra, dreta). */
const SPATIAL_ORDER: readonly WheelId[] = ['DE', 'DD', 'PE', 'PD']

const SEVERITY: Record<DamageSeverity, { label: string; dots: number }> = {
  low: { label: 'Lleu', dots: 1 },
  medium: { label: 'Moderat', dots: 2 },
  high: { label: 'Greu', dots: 3 },
}

/* ---------- etiquetes d'origen ---------- */

function Tag({ icon, children, dashed, color = 'var(--report-muted, #4b5059)' }: { icon: ReactNode; children: ReactNode; dashed?: boolean; color?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-px font-mono text-[10px] font-semibold whitespace-nowrap ${dashed ? 'border-dashed' : ''}`}
      style={{ color, borderColor: color }}
    >
      {icon}
      {children}
    </span>
  )
}

const MANUAL_COLOR = 'var(--report-manual, #6a46c8)'

function OriginTags({ source, mock, confidence }: { source?: DataSource; mock?: boolean; confidence?: number }) {
  if (!source && !mock) return null
  return (
    <span className="flex flex-wrap gap-1">
      {(source === 'auto' || source === 'mixed') && (
        <Tag icon={<ScanSearch className="size-3" aria-hidden />}>
          Anàlisi automàtica{source === 'auto' && confidence != null ? ` · ${formatConfidence(confidence)}` : ''}
        </Tag>
      )}
      {(source === 'manual' || source === 'mixed') && (
        <Tag icon={<Pencil className="size-3" aria-hidden />} color={MANUAL_COLOR}>
          {source === 'mixed' ? 'Corregit a mà' : 'Introduït a mà'}
        </Tag>
      )}
      {mock && (
        <Tag icon={<FlaskConical className="size-3" aria-hidden />} dashed color="var(--report-mock, #a14a00)">
          Simulat
        </Tag>
      )}
    </span>
  )
}

/* ---------- seccions ---------- */

function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="flex flex-1 items-center gap-3 font-display text-[12px] font-semibold tracking-[0.16em] text-[var(--report-muted)] uppercase">
        {children}
        <span aria-hidden className="h-px flex-1 bg-[var(--report-line)]" />
      </h2>
      {aside}
    </div>
  )
}

function Recommendation({ report, mock }: { report?: ReportResult; mock?: boolean }) {
  const status = report ? OVERALL_STATUS_VISUAL[report.overall_status] : 'pendent'
  const color = STATUS_COLOR[status]
  return (
    <section
      className="report-recommendation mt-5 overflow-hidden rounded-[14px] bg-gradient-to-b from-[#171a1f] to-[#0b0c0e] text-white shadow-[0_10px_30px_-14px_rgb(0_0_0/0.55)] print:border-2 print:border-[var(--report-ink)]"
      style={{ borderLeft: `2px solid ${color}` }}
    >
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-display text-[12px] font-semibold tracking-[0.16em] text-[#9aa1ab] uppercase">Què cal fer</p>
          <span className="flex items-center gap-2">
            {mock && <OriginTags mock />}
            <StatusBadge status={status} label={report ? OVERALL_STATUS_LABEL[report.overall_status] : undefined} size="sm" />
          </span>
        </div>
        <p className="mt-2 font-display text-[26px] leading-[1.1] font-semibold sm:text-[32px]">{report?.summary || DASH}</p>
        {report && report.recommendations.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1.5">
            {report.recommendations.map((r, i) => (
              <li key={i} className="flex gap-2 text-[15px] leading-snug text-[#e4e6ea]">
                <CircleCheck className="mt-0.5 size-4 shrink-0" style={{ color }} aria-hidden />
                {r}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function TireCard({ id, data }: { id: WheelId; data: ReportTire }) {
  const { tire, status, zoneStatus, source, mock } = data
  const mm: Record<TreadZoneId, number | undefined> = {
    interior: tire?.tread?.inner_mm ?? undefined,
    centre: tire?.tread?.center_mm ?? undefined,
    exterior: tire?.tread?.outer_mm ?? undefined,
  }
  const zones = Object.fromEntries(
    TREAD_ZONES.map(({ id: z }) => [z, { status: zoneStatus?.[z] ?? 'pendent', mm: mm[z] }]),
  ) as Record<TreadZoneId, { status: VisualStatus; mm?: number }>
  const sw = tire?.sidewall

  return (
    <div className="flex break-inside-avoid flex-col gap-3 rounded-[16px] border border-[var(--report-line)] bg-[var(--report-card)] p-4 sm:p-5 print:shadow-none">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 font-semibold leading-snug">
          <span className="mr-2 rounded border border-[var(--report-line)] px-1 py-px font-mono text-[11px] font-bold text-[var(--report-ink)]">{id}</span>
          {WHEEL_POSITIONS[id].label}
        </p>
        <StatusBadge status={status} size="sm" tone="light" />
      </div>

      <div className="flex items-end justify-between gap-3">
        <p className="leading-none">
          <span className="block font-display text-[12px] font-semibold tracking-[0.12em] text-[var(--report-muted)] uppercase">Dibuix mínim</span>
          <span className="mt-1.5 inline-block font-mono text-[48px] font-medium tracking-[-0.045em] tabular-nums">{formatMm(tire?.tread?.minimum_mm)}</span>
          <span className="ml-1 text-xs text-[var(--report-muted)]">mm</span>
        </p>
        <p className="pb-1 text-right font-mono text-[12px] leading-snug">
          {tireSize(sw)}
          <br />
          <span className="text-[var(--report-muted)]">{sw?.dot_week != null && sw.dot_year != null ? `DOT ${sw.dot_week}/${sw.dot_year}` : DASH}</span>
        </p>
      </div>

      <TreadZones zones={zones} tone="light" hideTitle />

      {tire?.recommendation && <p className="text-sm leading-snug text-[var(--report-ink)]">{tire.recommendation}</p>}

      <OriginTags source={source} mock={mock} confidence={tire?.tread?.confidence} />
    </div>
  )
}

function DamageCard({ d }: { d: ReportDamage }) {
  const { damage } = d
  const sev = SEVERITY[damage.severity]
  return (
    <li className="flex break-inside-avoid flex-col overflow-hidden rounded-xl border border-[var(--report-line)]">
      <div className="relative aspect-[4/3] bg-[var(--report-inset)]">
        {d.photoUrl ? (
          <img
            src={d.photoUrl}
            alt={`Captura del vídeo del dany ${d.number}: ${d.zoneLabel ?? damage.location}`}
            className="size-full object-contain"
          />
        ) : (
          <span className="grid size-full place-items-center text-center text-xs text-[var(--report-muted)]">
            <span className="flex flex-col items-center gap-1">
              <ImageOff className="size-5" aria-hidden />
              {damage.evidence_available ? 'Foto no disponible aquí' : 'Sense foto'}
            </span>
          </span>
        )}
        <span className="absolute top-2 left-2 grid size-7 place-items-center rounded-full bg-[#111] font-mono text-sm font-bold text-white">
          {d.number}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-2.5 text-sm">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 font-semibold leading-snug">{d.zoneLabel ?? damage.location}</p>
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[var(--report-ink)]" title="Gravetat">
            <span className="flex gap-0.5" aria-hidden>
              {[1, 2, 3].map((n) => (
                <i key={n} className={`block size-1.5 rounded-full ${n <= sev.dots ? 'bg-[var(--report-ink)]' : 'bg-[var(--report-line)]'}`} />
              ))}
            </span>
            {sev.label}
          </span>
        </div>
        <p className="text-xs text-[var(--report-muted)]">{d.typeLabel ?? damage.damage_type}</p>
        {damage.description && <p className="text-[13px] leading-snug text-[var(--report-ink)]">{damage.description}</p>}
        {d.photoUrl && damage.evidence && (
          <p className="font-mono text-[11px] text-[var(--report-muted)]">
            Fotograma del vídeo · {damage.evidence.timestamp_seconds.toLocaleString('ca-ES')} s
          </p>
        )}
        <div className="mt-auto pt-1">
          <OriginTags source={d.source} mock={d.mock} confidence={damage.confidence} />
        </div>
      </div>
    </li>
  )
}

/**
 * Informe per al client (FR-06, UX-02). Ordre: què cal fer, estat de cada roda, danys amb foto.
 * Honestedat: cada dada indica si ve de l'anàlisi automàtica o s'ha introduït a mà,
 * i si és simulada (`mock: true`). Es pot imprimir (classe .print-area a styles/index.css).
 */
export function CustomerReport({ vehicle, inspection, report, reportMock, tires, damages }: CustomerReportProps) {
  const anyMock = Boolean(reportMock || CAPTURE_ORDER.some((id) => tires[id].mock) || damages.some((d) => d.mock))
  const vehicleName = [vehicle?.make, vehicle?.model].filter(Boolean).join(' ') || DASH

  return (
    <article className="report-document print-area mx-auto w-full max-w-3xl rounded-[20px] bg-[var(--report-paper)] p-5 text-[var(--report-ink)] shadow-raised ring-1 ring-white/10 sm:p-8 print:max-w-none print:rounded-none print:p-0 print:shadow-none">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-[var(--report-line)] pb-6">
        <div>
          <p className="inline-flex items-center gap-2 font-display text-[13px] font-bold tracking-[0.24em]">
            <span aria-hidden className="h-3 w-[3px] rounded-full bg-rodi" />
            <span>
              RODI <span className="text-[var(--report-muted)]">VISION</span>
            </span>
          </p>
          <h1 className="mt-2 font-display text-[44px] leading-[0.92] font-semibold sm:text-[60px]">Estat del vehicle</h1>
        </div>
        <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-4 border-t border-[var(--report-line)] pt-5 text-sm sm:grid-cols-4">
          <div>
            <dt className="font-display text-[12px] font-semibold tracking-[0.14em] text-[var(--report-muted)] uppercase">Vehicle</dt>
            <dd className="font-semibold">{vehicleName}</dd>
          </div>
          <div>
            <dt className="font-display text-[12px] font-semibold tracking-[0.14em] text-[var(--report-muted)] uppercase">Matrícula</dt>
            <dd className="font-mono font-semibold tracking-wider">{vehicle?.plate || DASH}</dd>
          </div>
          <div>
            <dt className="font-display text-[12px] font-semibold tracking-[0.14em] text-[var(--report-muted)] uppercase">Quilòmetres</dt>
            <dd className="font-mono font-medium tabular-nums">{vehicle?.mileage_km != null ? vehicle.mileage_km.toLocaleString('ca') : DASH}</dd>
          </div>
          <div>
            <dt className="font-display text-[12px] font-semibold tracking-[0.14em] text-[var(--report-muted)] uppercase">Data</dt>
            <dd className="font-mono font-medium whitespace-nowrap tabular-nums">{formatDate(inspection?.created_at)}</dd>
          </div>
        </dl>
      </header>

      <Recommendation report={report} mock={reportMock} />
      {anyMock && (
        <p className="mt-5 flex items-start gap-2.5 rounded-[10px] border border-dashed border-[var(--report-mock)] bg-[color-mix(in_srgb,var(--report-mock)_8%,transparent)] px-3.5 py-2.5 text-sm leading-snug text-[var(--report-ink)]">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-[var(--report-mock)]" aria-hidden />
          <span>
            <b className="text-[var(--report-mock)]">Dades de demostració.</b> Les dades marcades com a «Simulat» provenen de respostes de prova, no de
            mesures reals d'aquest vehicle.
          </span>
        </p>
      )}


      <section className="mt-7">
        <SectionTitle
          aside={
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--report-muted)]">
              <svg width="16" height="4" aria-hidden>
                <line x1="0" x2="16" y1="2" y2="2" stroke="#ff3b3b" strokeWidth="1.5" strokeDasharray="4 3" />
              </svg>
              Límit legal 1,6 mm
            </span>
          }
        >
          Pneumàtics
        </SectionTitle>
        {/* Graella com el cotxe vist des de dalt: davant a dalt, esquerra a l'esquerra */}
        <div className="grid grid-cols-1 gap-3 min-[560px]:grid-cols-2">
          {SPATIAL_ORDER.map((id) => (
            <TireCard key={id} id={id} data={tires[id]} />
          ))}
        </div>
      </section>

      <section className="mt-7">
        <SectionTitle>Danys documentats</SectionTitle>
        {damages.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--report-line)] p-4 text-center text-sm text-[var(--report-muted)]">{DASH}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-3">
            {damages.map((d) => (
              <DamageCard key={d.damage.id} d={d} />
            ))}
          </ul>
        )}
      </section>

      <footer className="mt-7 flex flex-col gap-2 border-t border-[var(--report-line)] pt-3 text-xs text-[var(--report-muted)]">
        <p className="font-semibold text-[var(--report-ink)]">Com llegir aquest informe</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5">
            <OriginTags source="auto" /> mesurat per la càmera; el % és la confiança de l'anàlisi
          </span>
          <span className="inline-flex items-center gap-1.5">
            <OriginTags source="manual" /> comprovat i escrit pel recepcionista
          </span>
          <span className="inline-flex items-center gap-1.5">
            <OriginTags mock /> dada de prova, no real
          </span>
        </div>
        <p>
          Cada pneumàtic es mostra en tall: l'altura de cada bloc és el dibuix que queda a l'interior, al centre i a
          l'exterior. Per sota de la línia vermella, el pneumàtic no és legal.
          {inspection?.id && <span className="ml-1 font-mono">Ref. {inspection.id}</span>}
        </p>
      </footer>
    </article>
  )
}
