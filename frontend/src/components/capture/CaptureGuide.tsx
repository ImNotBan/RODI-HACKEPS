import { useId, type ReactNode } from 'react'
import { guideRotation, type RubberSide } from '../../lib/camera-frame'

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
  flanc: 'Encaixa la mida del pneumàtic (p. ex. 205/55 R16) dins de la franja',
  dibuix: "Moneda d'1 € vertical dins del solc, dins del cercle; la goma, a la línia",
}

/*
 * Geometria de la guia, en unitats del viewBox 300 × 400 (marc vertical 3:4, el mateix que
 * la foto). La guia s'estira amb el marc, així que la foto la conserva on es veu.
 */

// Flanc: secció de la part superior del pneumàtic. El text de la mida segueix l'arc.
const ARC_CX = 150
const ARC_CY = 560
const ARC_OUTER = 420
const ARC_INNER = 350
const ARC_TEXT = 385
const ARC_RIM = 300
const ARC_X0 = 18
const ARC_X1 = 282

const arcY = (radius: number, x: number) => ARC_CY - Math.sqrt(radius ** 2 - (x - ARC_CX) ** 2)

// Dibuix: la moneda ocupa ~40 % de l'amplada i deixa goma visible a banda i banda,
// que l'algoritme necessita per trobar la línia de superfície (backend/app/algorithms/coin.py).
const COIN_CX = 150
const COIN_CY = 180
const COIN_R = 62
const COIN_INNER_R = 43
const SURFACE_Y = 214
const COIN_HALF_CHORD = Math.sqrt(COIN_R ** 2 - (SURFACE_Y - COIN_CY) ** 2)

/**
 * Guia d'enquadrament dibuixada a sobre de la càmera o de la foto.
 * Les cantonades del visor són grogues (escaneig); la resta de la guia, blanca.
 */
export function GuideOverlay({ mode, rubberSide = 'bottom' }: { mode: CaptureMode; rubberSide?: RubberSide }) {
  const arcId = useId()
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
        <g>
          {/* Vora de la llanta, per orientar la foto */}
          <path
            d={`M70 ${arcY(ARC_RIM, 70)} A${ARC_RIM} ${ARC_RIM} 0 0 1 230 ${arcY(ARC_RIM, 230)}`}
            fill="none"
            stroke="white"
            strokeOpacity={0.25}
            strokeWidth={1.5}
            strokeDasharray="3 6"
          />
          {/* Franja on ha d'encaixar la mida */}
          <path
            d={`M${ARC_X0} ${arcY(ARC_OUTER, ARC_X0)} A${ARC_OUTER} ${ARC_OUTER} 0 0 1 ${ARC_X1} ${arcY(ARC_OUTER, ARC_X1)} L${ARC_X1} ${arcY(ARC_INNER, ARC_X1)} A${ARC_INNER} ${ARC_INNER} 0 0 0 ${ARC_X0} ${arcY(ARC_INNER, ARC_X0)} Z`}
            fill="white"
            fillOpacity={0.07}
            stroke="white"
            strokeWidth={2}
            strokeDasharray="7 5"
          />
          <path
            id={arcId}
            d={`M${ARC_X0} ${arcY(ARC_TEXT, ARC_X0)} A${ARC_TEXT} ${ARC_TEXT} 0 0 1 ${ARC_X1} ${arcY(ARC_TEXT, ARC_X1)}`}
            fill="none"
          />
          {/* Model: text fantasma amb la forma d'una mida real */}
          <text fill="white" fillOpacity={0.4} fontSize={25} fontWeight={700} fontFamily="var(--font-mono)" letterSpacing={1}>
            <textPath href={`#${arcId}`} startOffset="50%" textAnchor="middle" dominantBaseline="middle">
              205/55 R16 91V
            </textPath>
          </text>
          <text x={150} y={arcY(ARC_OUTER, 150) - 10} textAnchor="middle" fill="white" fontSize={12} fontWeight={600} fontFamily="var(--font-display)" letterSpacing={1}>
            Mida del pneumàtic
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
    <figure className={`flex w-full flex-col overflow-hidden rounded-2xl bg-black ${className}`}>
      <div className="relative isolate aspect-[3/4] w-full">
        <div className="absolute inset-0 -z-10">{children}</div>
        {!children && (
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_40%,#1c2027,#050607_70%)]" />
        )}
        <GuideOverlay mode={mode} />
      </div>
      {/* Sota el visor: no tapa les cantonades ni la foto */}
      <figcaption className="border-t border-white/10 bg-bg-2 px-4 py-3 text-center text-[13px] leading-[18px] text-fg-2">
        {hint ?? DEFAULT_HINT[mode]}
      </figcaption>
    </figure>
  )
}
