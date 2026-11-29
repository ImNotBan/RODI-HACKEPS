import type { TreadResult } from '../../services/api-types'
import { DASH, formatMm } from '../ui/format'
import { STATUS_COLOR, STATUS_LABEL, type VisualStatus } from '../ui/status'
import { StatusBadge } from '../ui/StatusBadge'

export type TreadZoneId = 'interior' | 'centre' | 'exterior'

export interface TreadZoneVisual {
  /** Estat de la zona, ja calculat fora d'aquest component (lib/tread-status.ts, Q-06). */
  status: VisualStatus
  /** Profunditat mesurada: TreadResult.inner_mm / center_mm / outer_mm. Sense dada: «—». */
  mm?: TreadResult['inner_mm']
}

interface TreadZonesProps {
  zones: Record<TreadZoneId, TreadZoneVisual>
  /** Estat global de la roda (la regla per calcular-lo és pendent; la decideix l'equip). */
  overall?: VisualStatus
  /** Sense etiquetes d'estat per zona ni llegenda (targetes petites). */
  compact?: boolean
  /** 'light' per a fons blancs (informe). */
  tone?: 'dark' | 'light'
  /** Amaga el títol (quan el contenidor ja en té). */
  hideTitle?: boolean
}

/** Mesures del contracte → mm per zona. No calcula cap estat: només col·loca els valors. */
export function treadZonesMm(tread?: TreadResult): Record<TreadZoneId, number | undefined> {
  return {
    interior: tread?.inner_mm ?? undefined,
    centre: tread?.center_mm ?? undefined,
    exterior: tread?.outer_mm ?? undefined,
  }
}

export const TREAD_ZONES: readonly { id: TreadZoneId; label: string }[] = [
  { id: 'interior', label: 'Interior' },
  { id: 'centre', label: 'Centre' },
  { id: 'exterior', label: 'Exterior' },
]

/** Profunditat mínima legal. Només és una línia de referència: no classifica res (Q-06). */
export const LEGAL_MIN_MM = 1.6

// Geometria del tall (unitats del viewBox)
const W = 320
const H = 146
const X0 = 34 // inici de la banda de rodament
const X1 = 314
const Y_BASE = 114 // 0 mm
const Y_TOP = 22 // màxim de l'escala
const GROOVE = 12
const RIB_W = (X1 - X0 - GROOVE * 2) / 3
const LABEL_GAP = 11 // separació vertical mínima entre dues etiquetes de l'eix (text de 9,5)

const THEME = {
  dark: {
    text: 'var(--color-fg)',
    muted: 'var(--color-muted)',
    grid: 'var(--color-line)',
    casing: 'var(--color-surface-3)',
    belt: 'var(--color-line-2)',
  },
  light: { text: 'var(--report-ink, #111)', muted: 'var(--report-muted, #6b7079)', grid: 'var(--report-line, #e3e5e9)', casing: 'var(--report-inset, #d5d8dd)', belt: 'var(--report-line, #aeb3bb)' },
}

/**
 * Perfil del pneumàtic en tall (FR-03, FR-05): quant dibuix queda a interior, centre i exterior,
 * amb la línia del límit legal d'1,6 mm. El color de cada bloc és l'estat de la zona,
 * que sempre s'escriu també en text.
 */
export function TreadZones({ zones, overall, compact, tone = 'dark', hideTitle }: TreadZonesProps) {
  const t = THEME[tone]
  const values = TREAD_ZONES.map(({ id }) => zones[id].mm).filter((v): v is number => v != null)
  // Escala fixa de 8 mm perquè les rodes es puguin comparar; s'amplia si una mesura la supera.
  const scaleMax = Math.max(8, Math.ceil(Math.max(0, ...values) / 2) * 2)
  const y = (mm: number) => Y_BASE - (Math.max(0, Math.min(mm, scaleMax)) / scaleMax) * (Y_BASE - Y_TOP)
  const ticks = Array.from({ length: scaleMax / 2 + 1 }, (_, i) => i * 2)
  const yLegal = y(LEGAL_MIN_MM)
  // L'etiqueta «1,6» del límit legal té prioritat: s'amaga la de la marca que la trepitjaria (el 2).
  const clearsLegal = (mm: number) => Math.abs(y(mm) - yLegal) >= LABEL_GAP

  const ariaLabel =
    'Perfil del dibuix. ' +
    TREAD_ZONES.map(({ id, label }) => {
      const z = zones[id]
      return `${label}: ${z.mm == null ? 'sense dada' : `${formatMm(z.mm)} mm`}, ${STATUS_LABEL[z.status]}`
    }).join('. ') +
    `. Límit legal ${formatMm(LEGAL_MIN_MM)} mm.`

  return (
    <div className="break-inside-avoid">
      {(!hideTitle || overall) && (
        <div className="mb-1 flex items-center justify-between gap-2">
          {!hideTitle && (
            <p className="font-display text-[12px] font-semibold tracking-[0.14em] uppercase" style={{ color: t.muted }}>
              Profunditat del dibuix
            </p>
          )}
          {overall && <StatusBadge status={overall} size="sm" tone={tone} />}
        </div>
      )}

      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={ariaLabel}>
        {/* Franja per sota del límit legal */}
        <rect
          x={X0}
          y={yLegal}
          width={X1 - X0}
          height={Y_BASE - yLegal}
          style={{ fill: 'var(--color-crit)', fillOpacity: 0.035 }}
        />

        {/* Escala en mm */}
        {ticks.map((mm) => (
          <g key={mm}>
            <line x1={X0} x2={X1} y1={y(mm)} y2={y(mm)} style={{ stroke: t.grid }} strokeWidth={1} />
            {clearsLegal(mm) && (
              <text x={X0 - 6} y={y(mm) + 3.5} textAnchor="end" fontSize={9.5} style={{ fill: t.muted, fontFamily: 'var(--font-mono)' }}>
                {mm}
              </text>
            )}
          </g>
        ))}
        <text x={X0 - 6} y={Y_TOP - 10} textAnchor="end" fontSize={9} style={{ fill: t.muted }}>
          mm
        </text>

        {/* Carcassa amb espatlles arrodonides i cinturó */}
        <path
          d={`M${X0 - 4},${Y_BASE} H${X1 + 4} V${Y_BASE + 10} Q${X1 + 4},${Y_BASE + 26} ${X1 - 14},${Y_BASE + 26} H${X0 + 14} Q${X0 - 4},${Y_BASE + 26} ${X0 - 4},${Y_BASE + 10} Z`}
          style={{ fill: t.casing }}
        />
        <line
          x1={X0 + 8}
          x2={X1 - 8}
          y1={Y_BASE + 8}
          y2={Y_BASE + 8}
          style={{ stroke: t.belt }}
          strokeWidth={2}
          strokeDasharray="6 3"
        />

        {/* Goma que queda a cada zona */}
        {TREAD_ZONES.map(({ id }, i) => {
          const z = zones[id]
          const x = X0 + i * (RIB_W + GROOVE)
          const cx = x + RIB_W / 2
          if (z.mm == null) {
            return (
              <g key={id}>
                <rect
                  x={x + 0.5}
                  y={Y_TOP}
                  width={RIB_W - 1}
                  height={Y_BASE - Y_TOP}
                  rx={4}
                  fill="none"
                  style={{ stroke: t.muted }}
                  strokeOpacity={0.55}
                  strokeDasharray="4 4"
                />
                <text
                  x={cx}
                  y={(Y_TOP + Y_BASE) / 2 + 6}
                  textAnchor="middle"
                  fontSize={18}
                  fontWeight={600}
                  style={{ fill: t.muted }}
                >
                  {DASH}
                </text>
              </g>
            )
          }
          const top = y(z.mm)
          const color = STATUS_COLOR[z.status]
          return (
            <g
              key={id}
              className="animate-rise motion-reduce:animate-none"
              style={{ animationDelay: `${i * 80}ms`, transformBox: 'fill-box' }}
            >
              <rect
                x={x}
                y={top}
                width={RIB_W}
                height={Math.max(Y_BASE - top, 0.5)}
                rx={3}
                style={{ fill: t.casing, stroke: color, strokeOpacity: 0.5, strokeWidth: 1 }}
              />
              <rect x={x} y={top} width={RIB_W} height={3} rx={1.5} style={{ fill: color }} />
              <text
                x={cx}
                y={Math.max(top - 7, 13)}
                textAnchor="middle"
                fontSize={14}
                fontWeight={700}
                style={{ fill: t.text, fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}
              >
                {formatMm(z.mm)}
                <tspan fontSize={9} fontWeight={400} style={{ fill: t.muted }}>
                  {' '}
                  mm
                </tspan>
              </text>
            </g>
          )
        })}

        {/* Límit legal */}
        <line
          x1={X0 - 4}
          x2={X1 + 4}
          y1={yLegal}
          y2={yLegal}
          style={{ stroke: 'var(--color-crit)' }}
          strokeWidth={1.5}
          strokeDasharray="5 4"
        />
        <text
          x={X0 - 6}
          y={yLegal + 3.5}
          textAnchor="end"
          fontSize={9.5}
          fontWeight={700}
          style={{ fill: 'var(--color-crit)', fontFamily: 'var(--font-mono)' }}
        >
          {formatMm(LEGAL_MIN_MM)}
        </text>
      </svg>

      {/* Nom i estat de cada zona, alineats amb els blocs */}
      <div
        className="grid grid-cols-3"
        style={{
          paddingLeft: `${(X0 / W) * 100}%`,
          paddingRight: `${((W - X1) / W) * 100}%`,
          columnGap: `${(GROOVE / W) * 100}%`,
        }}
      >
        {TREAD_ZONES.map(({ id, label }) => (
          <div key={id} className="flex min-w-0 flex-col items-center gap-1 text-center">
            <span className="font-display text-[12px] font-semibold tracking-[0.08em] uppercase" style={{ color: t.muted }}>
              {label}
            </span>
            {!compact && <StatusBadge status={zones[id].status} size="sm" tone={tone} wrap />}
          </div>
        ))}
      </div>

      {!compact && (
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]" style={{ color: t.muted }}>
          <span className="inline-flex items-center gap-1.5">
            <svg width="18" height="4" aria-hidden>
              <line
                x1="0"
                x2="18"
                y1="2"
                y2="2"
                style={{ stroke: 'var(--color-crit)' }}
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
            </svg>
            Límit legal {formatMm(LEGAL_MIN_MM)} mm
          </span>
          <span>Interior = costat del cotxe</span>
        </p>
      )}
    </div>
  )
}
