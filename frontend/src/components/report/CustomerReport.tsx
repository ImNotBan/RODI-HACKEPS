import { CircleCheck, FlaskConical, ImageOff, Pencil, ScanSearch } from 'lucide-react'
import { formatPlate, isValidPlate } from '../../lib/plate'
import { useId, useState, type ReactNode } from 'react'
import { BrandLogo, BrandPlate, BRAND_FOOTER } from '../brand/BrandLogo'
import { STATUS_ICON } from '../ui/StatusBadge'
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
  STATUS_LABEL,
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
    <span className="flex min-w-0 flex-wrap gap-1">
      {(source === 'auto' || source === 'mixed') && (
        <Tag icon={<ScanSearch className="size-3" aria-hidden />}>
          Automàtic{source === 'auto' && confidence != null ? ` · ${formatConfidence(confidence)}` : ''}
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
    <section className="report-recommendation mt-6 border-l-2 pl-4" style={{ borderColor: color }}>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={status} label={report ? OVERALL_STATUS_LABEL[report.overall_status] : undefined} size="sm" tone="light" />
        {mock && <OriginTags mock />}
      </div>
      <p className="mt-2.5 font-display text-[24px] leading-[1.12] font-semibold normal-case sm:text-[30px]">{report?.summary || DASH}</p>
      {report && report.recommendations.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5">
          {report.recommendations.map((r, i) => (
            <li key={i} className="flex gap-2 text-[15px] leading-snug">
              <CircleCheck className="mt-0.5 size-4 shrink-0" style={{ color }} aria-hidden />
              {r}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function TireCell({ id, data, index }: { id: WheelId; data: ReportTire; index: number }) {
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
    <li
      className="flex min-w-0 animate-rise break-inside-avoid flex-col gap-2.5 bg-[var(--report-paper)] p-3 motion-reduce:animate-none sm:p-4"
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[13px] font-semibold">
          <span className="mr-1.5 font-mono font-bold">{id}</span>
          <span className="text-[var(--report-muted)]">{WHEEL_POSITIONS[id].label}</span>
        </p>
      </div>
      <StatusBadge status={status} size="sm" tone="light" />
      <p className="flex items-baseline gap-1 leading-none">
        <span className="font-mono text-[40px] font-medium tracking-[-0.045em] tabular-nums sm:text-[48px]">{formatMm(tire?.tread?.minimum_mm)}</span>
        <span className="text-xs text-[var(--report-muted)]">mm</span>
      </p>
      {/* Al mòbil, la cel·la és estreta: les tres zones en xifres; des de 640 px, el perfil en tall. */}
      <dl className="grid grid-cols-3 gap-1 sm:hidden">
        {TREAD_ZONES.map(({ id: z, label }) => (
          <div key={z} className="min-w-0">
            <dt className="truncate text-[10px] tracking-[0.06em] text-[var(--report-muted)]">{label.slice(0, 3)}</dt>
            <dd className="flex items-center gap-1 font-mono text-[13px] tabular-nums">
              <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: STATUS_COLOR[zones[z].status] }} />
              {formatMm(zones[z].mm)}
            </dd>
          </div>
        ))}
      </dl>
      <div className="hidden sm:block">
        <TreadZones zones={zones} tone="light" hideTitle compact />
      </div>
      <p className="font-mono text-[12px] leading-snug">
        {tireSize(sw)}
        <span className="block text-[var(--report-muted)]">{sw?.dot_week != null && sw.dot_year != null ? `DOT ${sw.dot_week}/${sw.dot_year}` : DASH}</span>
      </p>
      {tire?.recommendation && <p className="text-[13px] leading-snug">{tire.recommendation}</p>}
      <div className="mt-auto">
        <OriginTags source={source} mock={mock} confidence={tire?.tread?.confidence} />
      </div>
    </li>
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
const TIME = new Intl.DateTimeFormat('ca', { hour: '2-digit', minute: '2-digit' })
const LEGEND: VisualStatus[] = ['correcte', 'planificar', 'canviar', 'critic']

/** Número de l'informe RV-AAAAMMDD-HHMM: data i hora d'inici de la inspecció (local, no és cap dada nova). */
export function reportNumber(inspection?: Partial<InspectionMetadata>): string {
  const d = inspection?.created_at ? new Date(inspection.created_at) : null
  if (!d || Number.isNaN(d.getTime())) return DASH
  const pad = (n: number) => String(n).padStart(2, '0')
  return `RV-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
}

/**
 * Informe per al client (FR-06, UX-02), maquetat com un document: capçalera de Rodi Motor Services,
 * què cal fer, les quatre rodes en una graella 2×2 (com el cotxe vist des de dalt) i els danys.
 * Honestedat: cada dada indica si ve de l'anàlisi automàtica o s'ha introduït a mà, i si és
 * simulada (`mock: true`). Es pot imprimir (classe .print-area a styles/index.css).
 */
export function CustomerReport({ vehicle, inspection, report, reportMock, tires, damages }: CustomerReportProps) {
  const anyMock = Boolean(reportMock || CAPTURE_ORDER.some((id) => tires[id].mock) || damages.some((d) => d.mock))
  const vehicleName = [vehicle?.make, vehicle?.model].filter(Boolean).join(' ') || DASH
  // Tècnic: camp lliure de la pantalla (no es desa ni s'envia); a l'imprès surt el text o «—».
  const [technician, setTechnician] = useState('')
  const techId = useId()
  const started = inspection?.created_at ? new Date(inspection.created_at) : null
  const time = started && !Number.isNaN(started.getTime()) ? TIME.format(started) : DASH
  const meta: [string, ReactNode][] = [
    ['Data', <span className="font-mono whitespace-nowrap tabular-nums">{formatDate(inspection?.created_at)}</span>],
    ['Hora', <span className="font-mono tabular-nums">{time}</span>],
  ]
  const vehicleRows: [string, ReactNode][] = [
    // Edmon: una matrícula fora del format actual s'ha entrat en mode manual (antiga o estrangera).
    ['Matrícula', <span className="font-mono font-semibold tracking-wider">{vehicle?.plate ? formatPlate(vehicle.plate, isValidPlate(vehicle.plate) ? 'spanish' : 'manual') : DASH}{vehicle?.plate && !isValidPlate(vehicle.plate) && <span className="ml-1.5 font-sans text-xs font-normal tracking-normal">(format manual)</span>}</span>],
    ['Vehicle', <span className="font-semibold">{vehicleName}</span>],
    ['Quilòmetres', <span className="font-mono tabular-nums">{vehicle?.mileage_km != null ? `${vehicle.mileage_km.toLocaleString('ca')} km` : DASH}</span>],
  ]

  return (
    <article className="report-document print-area mx-auto w-full max-w-3xl text-[var(--report-ink)] sm:rounded-[var(--radius-card)] sm:bg-[var(--report-paper)] sm:p-8 sm:overflow-hidden sm:shadow-raised sm:ring-1 sm:ring-white/10 print:max-w-none print:p-0 print:shadow-none">
      <header className="border-b border-[var(--report-line)] pb-5">
        {/* Edmon: franja groga de marca amb el logotip sobre placa i el número d'informe (en imprimir, neta sobre blanc) */}
        <div className="report-band -mx-4 -mt-1 flex items-stretch justify-between gap-3 bg-rodi pr-4 text-rodi-ink sm:-mx-8 sm:-mt-8 sm:pr-8 print:mx-0 print:mt-0 print:bg-transparent print:pr-0 print:text-[var(--report-ink)]">
          {/* Al mòbil estret el logotip s'encongeix (min-w-0) i el número d'informe no es retalla mai (shrink-0). */}
          <BrandPlate width={184} className="min-w-0 py-4 pl-4 sm:pl-8 print:!pl-0" />
          <p className="shrink-0 self-center text-right font-mono text-[11px] leading-4 font-semibold whitespace-nowrap">
            Núm. informe
            <span className="block text-[12px] font-bold">{reportNumber(inspection)}</span>
          </p>
        </div>
        <div aria-hidden className="hazard -mx-4 h-1.5 sm:-mx-8" />
        <h1 className="mt-6 font-display text-[30px] leading-[1] font-semibold sm:text-[40px]">Informe d'inspecció de pneumàtics</h1>
        <dl className="mt-4 grid grid-cols-3 gap-x-4 text-sm">
          {meta.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[11px] font-semibold tracking-[0.1em] text-[var(--report-muted)] uppercase">{k}</dt>
              <dd className="mt-0.5 truncate">{v}</dd>
            </div>
          ))}
          <div className="min-w-0">
            <dt className="text-[11px] font-semibold tracking-[0.1em] text-[var(--report-muted)] uppercase">
              <label htmlFor={techId}>Tècnic</label>
            </dt>
            <dd className="mt-0.5">
              <input
                id={techId}
                value={technician}
                onChange={(e) => setTechnician(e.target.value)}
                placeholder={DASH}
                autoComplete="name"
                className="no-print -mx-1 w-full rounded-md border border-transparent bg-transparent px-1 text-sm text-[var(--report-ink)] placeholder:text-[var(--report-muted)] hover:border-[var(--report-line)] focus:border-[var(--report-line)] focus:outline-none"
              />
              <span className="hidden print:inline">{technician || DASH}</span>
            </dd>
          </div>
        </dl>
      </header>

      <section aria-label="Vehicle" className="border-b border-[var(--report-line)] py-4">
        <dl className="grid grid-cols-3 gap-x-4 text-sm">
          {vehicleRows.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[11px] font-semibold tracking-[0.1em] text-[var(--report-muted)] uppercase">{k}</dt>
              <dd className="mt-0.5 truncate">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="mt-6 text-[11px] font-semibold tracking-[0.14em] text-[var(--report-muted)] uppercase">Resum</p>
      <Recommendation report={report} mock={reportMock} />
      {anyMock && (
        <p className="mt-5 flex items-start gap-2 text-[13px] leading-snug text-[var(--report-muted)]">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-[var(--report-mock)]" aria-hidden />
          <span>
            <b className="text-[var(--report-mock)]">Dades de demostració.</b> Les marcades com a «Simulat» provenen de respostes de prova,
            no de mesures reals d'aquest vehicle.
          </span>
        </p>
      )}

      <section className="mt-8">
        <SectionTitle
          aside={
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--report-muted)]">
              <svg width="16" height="4" aria-hidden>
                <line x1="0" x2="16" y1="2" y2="2" stroke="var(--color-crit)" strokeWidth="1.5" strokeDasharray="4 3" />
              </svg>
              Límit legal 1,6 mm
            </span>
          }
        >
          Pneumàtics
        </SectionTitle>
        {/* Graella com el cotxe vist des de dalt: davant a dalt, esquerra a l'esquerra. Separadors d'1 px. */}
        <ul className="report-tires grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-[var(--report-line)] bg-[var(--report-line)]">
          {SPATIAL_ORDER.map((id, i) => (
            <TireCell key={id} id={id} data={tires[id]} index={i} />
          ))}
        </ul>
        {/* Llegenda del semàfor: sempre icona + text (llindars a lib/tread-status, Q-06) */}
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px]" aria-label="Llegenda">
          {LEGEND.map((st) => {
            const Icon = STATUS_ICON[st]
            return (
              <li key={st} className="inline-flex items-center gap-1.5">
                <Icon className="size-3.5" style={{ color: STATUS_COLOR[st] }} aria-hidden />
                {STATUS_LABEL[st]}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="mt-8">
        <SectionTitle>Danys documentats</SectionTitle>
        {damages.length === 0 ? (
          <p className="py-2 text-sm text-[var(--report-muted)]">No s'ha documentat cap dany a la carrosseria.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {damages.map((d) => (
              <DamageCard key={d.damage.id} d={d} />
            ))}
          </ul>
        )}
      </section>

      <footer className="mt-8 flex flex-col gap-2.5 border-t border-[var(--report-line)] pt-4 text-xs leading-snug text-[var(--report-muted)]">
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5">
            <OriginTags source="auto" /> mesurat per la càmera
          </span>
          <span className="inline-flex items-center gap-1.5">
            <OriginTags source="manual" /> escrit pel tècnic
          </span>
          <span className="inline-flex items-center gap-1.5">
            <OriginTags mock /> dada de prova
          </span>
        </div>
        <p>
          Mesures orientatives obtingudes amb la càmera del mòbil. No substitueixen la comprovació amb profundímetre.
          Per sota de 1,6 mm el pneumàtic no és legal.
        </p>
        <div className="mt-2 flex items-center justify-between gap-3 border-t border-[var(--report-line)] pt-3">
          <BrandLogo width={184} />
          <p className="text-right text-[11px]">Generat amb {BRAND_FOOTER}</p>
        </div>
      </footer>
    </article>
  )
}
