import { useEffect, useId, useState, type CSSProperties } from 'react'
import { STATUS_COLOR, STATUS_LABEL, type VisualStatus } from '../ui/status'
import { WHEEL_POSITIONS, type WheelId } from '../../lib/wheel-positions'
import { CAPTURE_ORDER } from './capture-order'
import type { VehicleViewerProps } from './types'

/**
 * Vista superior SVG del vehicle (el davant és a dalt): «blueprint» de taller.
 * Alternativa del 3D amb la mateixa API (VehicleViewerProps) i la mateixa silueta de turisme
 * grafit (car.glb), perquè passar de 2D a 3D sigui coherent.
 *
 * Coordenades: origen al centre del cotxe; carrosseria de y −232 (morro) a y 234 (cua),
 * semiamplada 96. Les etiquetes són HTML (mida de lletra fixa i llegible a qualsevol escala)
 * i les línies guia, SVG.
 */

/** Centre de cada roda; les davanteres, lleugerament girades. */
const WHEEL_GEOMETRY: Record<WheelId, { x: number; y: number; side: -1 | 1; steer: number }> = {
  DE: { x: -100, y: -140, side: -1, steer: -2.5 },
  DD: { x: 100, y: -140, side: 1, steer: -2.5 },
  PE: { x: -100, y: 135, side: -1, steer: 0 },
  PD: { x: 100, y: 135, side: 1, steer: 0 },
}
const IDS = Object.keys(WHEEL_GEOMETRY) as WheelId[]
const TYRE_W = 24
const TYRE_H = 70
/** Desplaçament vertical del colze de la línia guia: davanteres amunt, posteriors avall. */
const leaderDy = (id: WheelId) => (WHEEL_GEOMETRY[id].y < 0 ? -18 : 18)

/** Mitja amplada / alçada del viewBox segons el que es mostra. */
function viewBoxFor(labels: boolean, orbit: boolean) {
  if (orbit) return { hx: 152, hy: 270 }
  if (labels) return { hx: 142, hy: 262 }
  return { hx: 126, hy: 248 }
}

/** Danys: fraccions 0–1 de l'extensió del cotxe (retrovisors inclosos) → coordenades. */
const damageX = (x: number) => -113 + x * 226
const damageY = (y: number) => -232 + y * 466

const BODY =
  'M0 -232 C34 -232 66 -229 80 -220 C90 -213 94 -200 95 -180 L96 -110 C96 -80 93 -60 93 -20 L93 60 C93 90 96 110 96 140 L95 190 C94 214 88 224 74 229 C56 233 28 234 0 234 ' +
  'C-28 234 -56 233 -74 229 C-88 224 -94 214 -95 190 L-96 140 C-96 110 -93 90 -93 60 L-93 -20 C-93 -60 -96 -80 -96 -110 L-95 -180 C-94 -200 -90 -213 -80 -220 C-66 -229 -34 -232 0 -232 Z'
const WINDSHIELD = 'M-80 -100 Q0 -122 80 -100 L70 -42 Q0 -54 -70 -42 Z'
const ROOF = 'M-70 -42 Q0 -54 70 -42 L70 102 Q0 110 -70 102 Z'
const REAR_GLASS = 'M-70 102 Q0 110 70 102 L76 150 Q0 162 -76 150 Z'
const SIDE_GLASS = (s: 1 | -1) => `M${76 * s} -40 L${85 * s} -72 L${87 * s} 96 L${76 * s} 99 Z`
const MIRROR = (s: 1 | -1) =>
  `M${90 * s} -86 C${100 * s} -88 ${110 * s} -84 ${113 * s} -78 C${114 * s} -72 ${110 * s} -68 ${104 * s} -68 L${91 * s} -70 Z`
const HEADLAMP = (s: 1 | -1) =>
  `M${54 * s} -227 C${70 * s} -226 ${82 * s} -219 ${89 * s} -207 L${86 * s} -204 C${78 * s} -214 ${68 * s} -220 ${54 * s} -222 Z`

/** L'animació d'entrada (dibuix del traç) només es fa la primera vegada de la sessió. */
let introPlayed = false

const CSS = `
.v2d-t{transition:stroke 320ms ease,fill 320ms ease,opacity 320ms ease}
.v2d-dash{animation:v2d-dash 9s linear infinite}
@keyframes v2d-dash{to{stroke-dashoffset:-48}}
.v2d-pulse{animation:v2d-pulse 1.8s ease-in-out infinite}
@keyframes v2d-pulse{0%,100%{opacity:.18}50%{opacity:.55}}
.v2d-scan{animation:v2d-scan 1.3s cubic-bezier(.45,0,.55,1) infinite alternate}
@keyframes v2d-scan{from{transform:translateY(-38px)}to{transform:translateY(38px)}}
.v2d-draw{stroke-dasharray:1;animation:v2d-draw 560ms cubic-bezier(.65,0,.35,1) both}
@keyframes v2d-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
.v2d-fade{animation:v2d-fade 420ms ease-out 180ms both}
@keyframes v2d-fade{from{opacity:0}}
.v2d-wheel{cursor:pointer;outline:none}
.v2d-press{transition:transform 160ms cubic-bezier(.2,.8,.2,1);transform-box:fill-box;transform-origin:center}
.v2d-wheel:active .v2d-press{transform:scale(.93)}
.v2d-hl,.v2d-focus{opacity:0;transition:opacity 180ms ease}
.v2d-wheel:hover .v2d-hl,.v2d-wheel:focus-visible .v2d-hl{opacity:1}
.v2d-wheel:focus-visible .v2d-focus{opacity:1}
.v2d-chip{transition:border-color 320ms ease,background-color 320ms ease,scale 160ms ease}
.v2d-chip:active{scale:.96}
@media (prefers-reduced-motion:reduce){
  .v2d-dash,.v2d-pulse,.v2d-draw,.v2d-fade{animation:none!important}
  .v2d-scan{animation:none!important;transform:none}
  .v2d-press,.v2d-chip,.v2d-t{transition:none!important}
  .v2d-wheel:active .v2d-press{transform:none}
  .v2d-chip:active{scale:none}
}`

export function Vehicle2D({
  wheels,
  damages = [],
  selectedWheel = null,
  selectedDamage = null,
  onSelectWheel,
  onSelectDamage,
  showOrbit = false,
  showLabels = true,
  ambient = false,
  className = '',
}: VehicleViewerProps) {
  const uid = useId().replace(/:/g, '')
  const [intro] = useState(() => !introPlayed)
  useEffect(() => {
    introPlayed = true
  }, [])

  const labels = showLabels && !ambient
  const { hx, hy } = viewBoxFor(labels, showOrbit)
  const ratio = hx / hy // amplada / alçada del viewBox
  // Roda «activa»: la seleccionada o, a la vista de pneumàtics, la següent de l'ordre de captura
  // (la primera encara no acabada, com nextUncapturedWheel: una roda a mig capturar continua sent la següent).
  const next = CAPTURE_ORDER.find((id) => wheels[id] === 'pendent' || wheels[id] === 'processant') ?? null
  const active = selectedWheel ?? (labels && !showOrbit ? next : null)

  const chipTop = (id: WheelId) => `${((WHEEL_GEOMETRY[id].y + leaderDy(id) + hy) / (2 * hy)) * 100}%`

  const chip = (id: WheelId) => {
    const g = WHEEL_GEOMETRY[id]
    const status = wheels[id]
    const isActive = active === id
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectWheel?.(id)}
        aria-label={`${WHEEL_POSITIONS[id].label}: ${STATUS_LABEL[status]}`}
        aria-pressed={selectedWheel === id}
        className={`v2d-chip absolute flex min-h-11 min-w-[62px] -translate-y-1/2 flex-col justify-center gap-0.5 rounded-[10px] border px-2 py-1.5 backdrop-blur-md sm:px-2.5 ${
          g.side < 0 ? 'items-end text-right' : 'items-start text-left'
        } ${isActive ? 'border-rodi/60 bg-bg/80' : 'border-line-2/80 bg-bg/65 hover:border-fg-2/50'}`}
        style={{ top: chipTop(id), [g.side < 0 ? 'right' : 'left']: 'var(--v2d-lead)' }}
      >
        {/* Continuació de la línia guia fins a la vora del cotxe (pantalles amples) */}
        <span
          aria-hidden
          className={`pointer-events-none absolute top-1/2 h-px ${isActive ? 'bg-fg/85' : 'bg-fg-2/45'}`}
          style={{ width: 'var(--v2d-lead)', [g.side < 0 ? 'left' : 'right']: 'calc(100% + 1px)' }}
        />
        <span
          className={`font-display text-[17px] leading-none font-semibold tracking-[0.06em] ${isActive ? 'text-rodi' : 'text-fg'}`}
        >
          {id}
        </span>
        <span className={`flex items-center gap-1.5 text-[11px] leading-tight font-medium text-fg-2 ${g.side < 0 ? 'flex-row-reverse' : ''}`}>
          <span
            aria-hidden
            className={`size-1.5 shrink-0 rounded-full ${status === 'processant' ? 'animate-soft-pulse' : ''}`}
            style={{ background: STATUS_COLOR[status] }}
          />
          <span className="whitespace-nowrap">{STATUS_LABEL[status]}</span>
        </span>
      </button>
    )
  }

  const stageStyle: CSSProperties = {
    height: `min(calc(100cqh - 24px), calc((100cqw - 2 * var(--v2d-col) - 4px) / ${ratio}))`,
  }

  return (
    <div
      className={`relative grid h-full w-full place-items-center ${labels ? '[--v2d-col:74px] [--v2d-lead:0px] sm:[--v2d-col:120px] lg:[--v2d-col:184px] lg:[--v2d-lead:64px]' : '[--v2d-col:0px]'} ${className}`}
      style={{ containerType: 'size' }}
    >
      <style>{CSS}</style>
      {/* Terra d'estudi: graella tècnica molt tènue, esvaïda cap a les vores */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(color-mix(in oklab, var(--color-fg) 5%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in oklab, var(--color-fg) 5%, transparent) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
          backgroundPosition: 'center',
          maskImage: 'radial-gradient(ellipse 60% 62% at 50% 50%, #000 30%, transparent 78%)',
          WebkitMaskImage: 'radial-gradient(ellipse 60% 62% at 50% 50%, #000 30%, transparent 78%)',
        }}
      />

      <div className="relative flex" style={stageStyle}>
        {labels && (
          <div className="relative w-[var(--v2d-col)] shrink-0">
            {IDS.filter((i) => WHEEL_GEOMETRY[i].side < 0).map(chip)}
          </div>
        )}

        <svg
          viewBox={`${-hx} ${-hy} ${2 * hx} ${2 * hy}`}
          className="block h-full shrink-0 overflow-visible"
          style={{ aspectRatio: `${2 * hx} / ${2 * hy}` }}
          role="group"
          aria-label="Vista superior del vehicle"
        >
          <defs>
            <linearGradient id={`${uid}body`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#17181a" />
              <stop offset="0.16" stopColor="#26272a" />
              <stop offset="0.5" stopColor="#3a3b3f" />
              <stop offset="0.84" stopColor="#26272a" />
              <stop offset="1" stopColor="#17181a" />
            </linearGradient>
            <radialGradient id={`${uid}studio`} cx="0.5" cy="0.42" r="0.5" gradientTransform="translate(0.5 0.42) scale(0.38 1) translate(-0.5 -0.42)">
              <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}glass`} x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stopColor="#2a3340" stopOpacity="0.95" />
              <stop offset="0.55" stopColor="#0b0e12" stopOpacity="0.92" />
              <stop offset="1" stopColor="#10151c" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id={`${uid}tyre`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#060607" />
              <stop offset="0.25" stopColor="#1b1c1e" />
              <stop offset="0.5" stopColor="#222326" />
              <stop offset="0.75" stopColor="#1b1c1e" />
              <stop offset="1" stopColor="#060607" />
            </linearGradient>
            <radialGradient id={`${uid}hl`}>
              <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}scan`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--color-proc)" stopOpacity="0" />
              <stop offset="0.5" stopColor="var(--color-proc)" stopOpacity="0.85" />
              <stop offset="1" stopColor="var(--color-proc)" stopOpacity="0" />
            </linearGradient>
            <radialGradient id={`${uid}floor`}>
              <stop offset="0" stopColor="var(--color-fg)" stopOpacity="0.09" />
              <stop offset="1" stopColor="var(--color-fg)" stopOpacity="0" />
            </radialGradient>
            <filter id={`${uid}soft`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="9" />
            </filter>
            <filter id={`${uid}glow`} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="3.5" />
            </filter>
          </defs>

          {/* Plataforma: llum d'estudi, eix i cotes mínimes, ombra de contacte */}
          <g aria-hidden>
            <ellipse cx={0} cy={0} rx={150} ry={275} fill={`url(#${uid}floor)`} />
            <line x1={0} x2={0} y1={-hy + 4} y2={hy - 4} stroke="var(--color-fg)" strokeOpacity={0.12} strokeDasharray="2 6" vectorEffect="non-scaling-stroke" />
            {labels &&
              [-140, 135].map((ay) => (
                <line key={ay} x1={-hx} x2={hx} y1={ay} y2={ay} stroke="var(--color-fg)" strokeOpacity={0.07} strokeDasharray="2 5" vectorEffect="non-scaling-stroke" />
              ))}
            {!showOrbit && (
              <g stroke="var(--color-fg)" strokeOpacity={0.22}>
                <line x1={-6} x2={6} y1={-244} y2={-244} vectorEffect="non-scaling-stroke" />
                <line x1={-6} x2={6} y1={246} y2={246} vectorEffect="non-scaling-stroke" />
              </g>
            )}
            <path d={BODY} transform="translate(0 6) scale(1.04)" fill="#000" opacity={0.55} filter={`url(#${uid}soft)`} />
          </g>

          {showOrbit && (
            <g aria-hidden>
              <ellipse cx={0} cy={0} rx={140} ry={258} fill="none" stroke="var(--color-fg-2)" strokeOpacity={0.6} strokeWidth={1} strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
              {/* La volta comença on acaba l'última roda (DD) i gira en sentit antihorari */}
              <circle cx={140} cy={-60} r={6} fill="var(--color-fg)" />
              <path d="M140 -78 l-6 9 h12 z" fill="var(--color-fg)" />
            </g>
          )}

          {/* Carrosseria */}
          <g aria-hidden>
            <g className={intro ? 'v2d-fade' : undefined}>
              <path d={BODY} fill={`url(#${uid}body)`} />
              <path d={BODY} fill={`url(#${uid}studio)`} />
              {/* Línies del capó i del maleter */}
              <g fill="none" stroke="#fff" strokeOpacity={0.09}>
                <path d="M40 -105 C44 -150 48 -190 54 -219" vectorEffect="non-scaling-stroke" />
                <path d="M-40 -105 C-44 -150 -48 -190 -54 -219" vectorEffect="non-scaling-stroke" />
                <path d="M-70 176 Q0 186 70 176" vectorEffect="non-scaling-stroke" />
              </g>
              {/* Vidres fumats */}
              <path d={WINDSHIELD} fill={`url(#${uid}glass)`} stroke="#fff" strokeOpacity={0.14} vectorEffect="non-scaling-stroke" />
              <path d={ROOF} fill="#2c2d31" stroke="#fff" strokeOpacity={0.08} vectorEffect="non-scaling-stroke" />
              <path d="M-50 -30 Q0 -40 50 -30 L46 70 Q0 76 -46 70 Z" fill={`url(#${uid}studio)`} opacity={0.35} />
              <path d={REAR_GLASS} fill={`url(#${uid}glass)`} stroke="#fff" strokeOpacity={0.14} vectorEffect="non-scaling-stroke" />
              {([-1, 1] as const).map((s) => (
                <g key={s}>
                  <path d={SIDE_GLASS(s)} fill={`url(#${uid}glass)`} stroke="#fff" strokeOpacity={0.1} vectorEffect="non-scaling-stroke" />
                  {/* Pilar B */}
                  <line x1={74 * s} x2={88 * s} y1={28} y2={28} stroke="#2c2d31" strokeWidth={5} />
                  {/* Junts de les portes */}
                  {[-64, 30, 112].map((y) => (
                    <line key={y} x1={86 * s} x2={95 * s} y1={y} y2={y} stroke="#000" strokeOpacity={0.45} vectorEffect="non-scaling-stroke" />
                  ))}
                  <path d={MIRROR(s)} fill="#2a2b2e" stroke="#fff" strokeOpacity={0.16} vectorEffect="non-scaling-stroke" />
                  <path d={HEADLAMP(s)} fill="var(--color-car-lamp)" opacity={0.45} />
                  <path d={`M${28 * s} 231.5 C${58 * s} 230 ${80 * s} 225 ${91 * s} 212`} fill="none" stroke="#8c2328" strokeOpacity={0.7} strokeWidth={2.4} strokeLinecap="round" />
                </g>
              ))}
            </g>
            {/* Contorn: traç fi blanc (es dibuixa a l'entrada) */}
            <path
              d={BODY}
              fill="none"
              stroke="#fff"
              strokeOpacity={0.22}
              strokeWidth={1.25}
              vectorEffect="non-scaling-stroke"
              pathLength={1}
              className={intro ? 'v2d-draw' : undefined}
            />
          </g>

          {/* Línies guia cap a les etiquetes */}
          {labels &&
            IDS.map((id) => {
              const g = WHEEL_GEOMETRY[id]
              const x0 = g.x + g.side * 20
              const x1 = g.x + g.side * 30
              const y1 = g.y + leaderDy(id)
              const isActive = active === id
              return (
                <g key={id} aria-hidden>
                  <polyline
                    points={`${x0},${g.y} ${x1},${y1} ${g.side * hx},${y1}`}
                    fill="none"
                    stroke={isActive ? 'var(--color-fg)' : 'var(--color-fg-2)'}
                    strokeOpacity={isActive ? 0.85 : 0.45}
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                    className="v2d-t"
                  />
                  <circle cx={x0} cy={g.y} r={2.4} fill={isActive ? 'var(--color-fg)' : 'var(--color-fg-2)'} className="v2d-t" />
                </g>
              )
            })}

          {/* Rodes */}
          {IDS.map((id) => (
            <Wheel
              key={id}
              id={id}
              uid={uid}
              status={wheels[id]}
              active={active === id}
              selected={selectedWheel === id}
              onSelect={onSelectWheel}
            />
          ))}

          {/* Marcadors de danys */}
          {damages.map((d) => {
            const cx = damageX(d.x)
            const cy = damageY(d.y)
            const selected = selectedDamage === d.id
            return (
              <g
                key={d.id}
                role="button"
                tabIndex={0}
                aria-label={`Dany ${d.number}`}
                aria-pressed={selected}
                onClick={() => onSelectDamage?.(d.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectDamage?.(d.id)
                  }
                }}
                className="v2d-wheel"
              >
                <circle cx={cx} cy={cy} r={26} fill="transparent" />
                {/* Anell groc: seleccionat, o focus de teclat */}
                <circle
                  className={selected ? undefined : 'v2d-focus'}
                  cx={cx}
                  cy={cy}
                  r={21}
                  fill="none"
                  stroke="var(--color-rodi)"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
                <g className="v2d-press">
                  <circle cx={cx} cy={cy} r={15} fill="var(--color-fg)" stroke="var(--color-bg)" strokeWidth={2.5} />
                  <text x={cx} y={cy + 6} textAnchor="middle" fontSize={17} fontWeight={700} fill="var(--color-bg)" fontFamily="var(--font-mono)">
                    {d.number}
                  </text>
                </g>
              </g>
            )
          })}
        </svg>

        {labels && (
          <div className="relative w-[var(--v2d-col)] shrink-0">
            {IDS.filter((i) => WHEEL_GEOMETRY[i].side > 0).map(chip)}
          </div>
        )}
      </div>
    </div>
  )
}

interface WheelProps {
  id: WheelId
  uid: string
  status: VisualStatus
  /** Seleccionada o següent: anell groc Rodi (l'únic groc fort de la vista). */
  active: boolean
  selected: boolean
  onSelect?: (id: WheelId) => void
}

/** Pneumàtic vist des de dalt, amb l'anell d'estat. */
function Wheel({ id, uid, status, active, selected, onSelect }: WheelProps) {
  const g = WHEEL_GEOMETRY[id]
  const x = g.x - TYRE_W / 2
  const y = g.y - TYRE_H / 2
  const done = status !== 'pendent' && status !== 'processant'
  const color = STATUS_COLOR[status]
  const ring = { x: g.x - 17, y: g.y - 41, w: 34, h: 82, rx: 12 }
  const clip = `${uid}clip${id}`

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${WHEEL_POSITIONS[id].label}: ${STATUS_LABEL[status]}`}
      aria-pressed={selected}
      onClick={() => onSelect?.(id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect?.(id)
        }
      }}
      className="v2d-wheel"
    >
      {/* Zona tocable ampliada */}
      <rect x={g.x - 30} y={g.y - 52} width={60} height={104} fill="transparent" />

      {/* Focus de teclat */}
      <rect
        className="v2d-focus"
        x={ring.x - 6}
        y={ring.y - 6}
        width={ring.w + 12}
        height={ring.h + 12}
        rx={ring.rx + 5}
        fill="none"
        stroke="var(--color-fg)"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />

      {/* Fons tènue de l'estat (fet) */}
      {done && <rect x={ring.x} y={ring.y} width={ring.w} height={ring.h} rx={ring.rx} fill={color} fillOpacity={0.12} className="v2d-t" />}

      {/* Anell d'estat */}
      {active ? (
        <>
          <rect className="v2d-pulse" x={ring.x} y={ring.y} width={ring.w} height={ring.h} rx={ring.rx} fill="none" stroke="var(--color-rodi)" strokeWidth={7} filter={`url(#${uid}glow)`} />
          <rect className="v2d-t" x={ring.x} y={ring.y} width={ring.w} height={ring.h} rx={ring.rx} fill="none" stroke="var(--color-rodi)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </>
      ) : status === 'pendent' ? (
        <rect
          className="v2d-dash v2d-t"
          x={ring.x}
          y={ring.y}
          width={ring.w}
          height={ring.h}
          rx={ring.rx}
          fill="none"
          stroke={color}
          strokeOpacity={0.8}
          strokeWidth={1}
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
      ) : (
        <rect className="v2d-t" x={ring.x} y={ring.y} width={ring.w} height={ring.h} rx={ring.rx} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      )}

      {/* Pneumàtic: goma amb espatlles fosques i ranures longitudinals */}
      <g transform={g.steer ? `rotate(${g.steer} ${g.x} ${g.y})` : undefined}>
        <g className="v2d-press">
          <clipPath id={clip}>
            <rect x={x} y={y} width={TYRE_W} height={TYRE_H} rx={7} />
          </clipPath>
          <rect x={x} y={y} width={TYRE_W} height={TYRE_H} rx={7} fill={`url(#${uid}tyre)`} stroke="#000" strokeOpacity={0.6} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          <g clipPath={`url(#${clip})`}>
            {[-6.5, 0, 6.5].map((dx) => (
              <line key={dx} x1={g.x + dx} x2={g.x + dx} y1={y + 4} y2={y + TYRE_H - 4} stroke="#000" strokeOpacity={0.85} strokeWidth={1.6} />
            ))}
            {Array.from({ length: 11 }, (_, i) => y + 5 + i * 6).map((ty) => (
              <g key={ty} stroke="#3a3b3f" strokeOpacity={0.55} strokeWidth={0.9}>
                <line x1={x + 1.5} x2={g.x - 8} y1={ty} y2={ty + 2} />
                <line x1={g.x + 8} x2={x + TYRE_W - 1.5} y1={ty + 2} y2={ty} />
              </g>
            ))}
            <rect x={x + 2.5} y={y} width={2} height={TYRE_H} fill="#fff" opacity={0.07} />
            {status === 'processant' && (
              <rect className="v2d-scan" x={x - 2} y={g.y - 7} width={TYRE_W + 4} height={14} fill={`url(#${uid}scan)`} />
            )}
          </g>
          {/* Realçat de llum (hover / focus) */}
          <ellipse className="v2d-hl" cx={g.x} cy={g.y} rx={26} ry={44} fill={`url(#${uid}hl)`} />
        </g>
      </g>
    </g>
  )
}
