import { useId, type ReactNode } from 'react'
import { guideRotation, type RubberSide } from '../../lib/camera-frame'
import { TIRE_GUIDE } from '../../lib/tire-alignment'

export type CaptureMode = 'flanc' | 'dibuix'

interface CaptureGuideProps {
  mode: CaptureMode
  /** Text d'ajuda sota la guia. */
  hint?: string
  /** Foto que va sota la guia (la càmera en directe és a CameraViewfinder). */
  children?: ReactNode
  className?: string
}

export const DEFAULT_HINT: Record<CaptureMode, string> = {
  flanc: 'Encaixa tot el pneumàtic dins del cercle: es posa verd quan està alineat i la mida queda visible',
  dibuix: "Moneda d'1 € vertical dins del solc, dins del cercle; la goma, a la línia",
}

/*
 * Geometria de la guia, en unitats del viewBox 300 × 400 (marc vertical 3:4, el mateix que
 * la foto). La guia s'estira amb el marc, així que la foto la conserva on es veu.
 */

// Flanc: el pneumàtic sencer dins del cercle (lib/tire-alignment comprova que hi encaixi).
const { cx: TIRE_CX, cy: TIRE_CY, outerR: TIRE_R, rimR: RIM_R, textR: TEXT_R } = TIRE_GUIDE
/** Punt del cercle de radi r a l'angle (graus, horari des de la dreta, com l'SVG). */
const onCircle = (r: number, degrees: number) => {
  const angle = (degrees * Math.PI) / 180
  return `${TIRE_CX + r * Math.cos(angle)} ${TIRE_CY + r * Math.sin(angle)}`
}
/** El visor sempre és negre: verd viu sigui quin sigui el tema de l'app. */
const ALIGNED_COLOR = '#22c55e'

// Dibuix: la moneda ocupa ~40 % de l'amplada i deixa goma visible a banda i banda,
// que l'algoritme necessita per trobar la línia de superfície (backend/app/algorithms/coin.py).
const COIN_CX = 150
const COIN_CY = 180
const COIN_R = 62
const COIN_INNER_R = 43
const SURFACE_Y = 214
const COIN_HALF_CHORD = Math.sqrt(COIN_R ** 2 - (SURFACE_Y - COIN_CY) ** 2)

interface GuideOverlayProps {
  mode: CaptureMode
  rubberSide?: RubberSide
  /** Flanc: el pneumàtic encaixa amb el cercle (detecció en directe del visor). */
  aligned?: boolean
}

/**
 * Guia d'enquadrament dibuixada a sobre de la càmera o de la foto.
 * Les cantonades del visor són grogues (escaneig); la resta de la guia, blanca, i el cercle
 * del flanc es torna verd quan el pneumàtic hi encaixa.
 */
export function GuideOverlay({ mode, rubberSide = 'bottom', aligned = false }: GuideOverlayProps) {
  const arcId = useId()
  const tireColor = aligned ? ALIGNED_COLOR : 'white'
  return (
    <svg
      viewBox="0 0 300 400"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden
    >
      {/* Cantonades del visor */}
      {['M18 52 V18 H52', 'M248 18 H282 V52', 'M282 348 V382 H248', 'M52 382 H18 V348'].map((d) => (
        <path key={d} d={d} fill="none" stroke="var(--color-rodi)" strokeOpacity={0.9} strokeWidth={2} strokeLinecap="round" />
      ))}

      {mode === 'flanc' ? (
        <g data-aligned={aligned}>
          {/* Vora exterior del pneumàtic: la que es comprova en directe */}
          <circle
            cx={TIRE_CX}
            cy={TIRE_CY}
            r={TIRE_R}
            fill={aligned ? ALIGNED_COLOR : 'none'}
            fillOpacity={aligned ? 0.06 : 0}
            stroke={tireColor}
            strokeWidth={aligned ? 3.5 : 2.5}
            strokeDasharray={aligned ? undefined : '8 5'}
            style={{ transition: 'stroke 150ms ease-out, stroke-width 150ms ease-out' }}
          />
          {/* Vora de la llanta, per orientar la foto */}
          <circle
            cx={TIRE_CX}
            cy={TIRE_CY}
            r={RIM_R}
            fill="none"
            stroke={tireColor}
            strokeOpacity={0.35}
            strokeWidth={1.5}
            strokeDasharray="3 6"
          />
          {/* Model: text fantasma amb la forma d'una mida real, on sol anar al flanc */}
          <path id={arcId} d={`M${onCircle(TEXT_R, 200)} A${TEXT_R} ${TEXT_R} 0 0 1 ${onCircle(TEXT_R, 340)}`} fill="none" />
          <text fill="white" fillOpacity={0.4} fontSize={15} fontWeight={700} fontFamily="var(--font-mono)" letterSpacing={1}>
            <textPath href={`#${arcId}`} startOffset="50%" textAnchor="middle" dominantBaseline="middle">
              205/55 R16 91V
            </textPath>
          </text>
          <text
            x={TIRE_CX}
            y={TIRE_CY - TIRE_R - 9}
            textAnchor="middle"
            fill={tireColor}
            fontSize={12}
            fontWeight={600}
            fontFamily="var(--font-display)"
            letterSpacing={1}
          >
            {aligned ? 'Alineat · fes la foto' : 'Tot el pneumàtic dins del cercle'}
          </text>
        </g>
      ) : (
        // Girada perquè la goma quedi on la veu el recepcionista (mòbil dret o de costat).
        <g transform={`rotate(${guideRotation(rubberSide)} 150 200)`}>
          {/* Goma per sota de la superfície */}
          <rect x={18} y={SURFACE_Y} width={264} height={382 - SURFACE_Y} fill="black" fillOpacity={0.18} />
          {/* Moneda: part visible contínua, part amagada dins la goma puntejada */}
          <path
            d={`M${COIN_CX - COIN_HALF_CHORD} ${SURFACE_Y} A${COIN_R} ${COIN_R} 0 1 1 ${COIN_CX + COIN_HALF_CHORD} ${SURFACE_Y}`}
            fill="white"
            fillOpacity={0.06}
            stroke="white"
            strokeWidth={2.5}
          />
          <path
            d={`M${COIN_CX - COIN_HALF_CHORD} ${SURFACE_Y} A${COIN_R} ${COIN_R} 0 0 0 ${COIN_CX + COIN_HALF_CHORD} ${SURFACE_Y}`}
            fill="none"
            stroke="white"
            strokeOpacity={0.45}
            strokeWidth={1.5}
            strokeDasharray="3 4"
          />
          {/* Límit entre la vora daurada i el centre platejat */}
          <circle
            cx={COIN_CX}
            cy={COIN_CY}
            r={COIN_INNER_R}
            fill="none"
            stroke="white"
            strokeOpacity={0.3}
            strokeWidth={1.2}
            strokeDasharray="4 4"
          />
          <text x={COIN_CX} y={COIN_CY + 4} textAnchor="middle" fill="white" fillOpacity={0.55} fontSize={13} fontWeight={700}>
            1 €
          </text>
          {/* Superfície del pneumàtic: horitzontal i a l'altura de la lent */}
          <line x1={18} y1={SURFACE_Y} x2={282} y2={SURFACE_Y} stroke="white" strokeWidth={2.5} />
          <text x={24} y={SURFACE_Y + 18} fill="white" fontSize={11.5} fontWeight={600} fontFamily="var(--font-display)" letterSpacing={1}>
            Superfície de la goma
          </text>
          <text x={COIN_CX} y={COIN_CY - COIN_R - 12} textAnchor="middle" fill="white" fontSize={12} fontWeight={600} fontFamily="var(--font-display)" letterSpacing={1}>
            Moneda vertical, de cara
          </text>
        </g>
      )}
    </svg>
  )
}

/**
 * Marc d'enquadrament amb la foto feta a sota. La forma exacta depèn del protocol de
 * l'equip de visió (FR-04). Té la mateixa proporció 3:4 que la foto del visor, perquè la
 * guia quedi on l'usuari l'ha encaixat.
 */
export function CaptureGuide({ mode, hint, children, className = '' }: CaptureGuideProps) {
  return (
    <figure className={`flex w-full flex-col overflow-hidden rounded-[var(--radius-card)] bg-black ${className}`}>
      <div className="relative isolate aspect-[3/4] w-full">
        <div className="absolute inset-0 -z-10">{children}</div>
        {!children && (
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_40%,#1c2027,#050607_70%)]" />
        )}
        <GuideOverlay mode={mode} />
      </div>
      {/* Sota el visor: no tapa les cantonades ni la foto */}
      <figcaption className="border-t border-white/10 bg-bg-2 px-4 py-2.5 text-center text-[13px] leading-[18px] text-fg-2">
        {hint ?? DEFAULT_HINT[mode]}
      </figcaption>
    </figure>
  )
}
