import type { ReactNode } from 'react'

export type CaptureMode = 'flanc' | 'dibuix'

interface CaptureGuideProps {
  mode: CaptureMode
  /** Text d'ajuda sota la guia. */
  hint?: string
  /**
   * Imatge o vídeo en directe que va sota la guia.
   * TODO(Laia): la càmera (input natiu o getUserMedia) és de hooks/usePhotoCapture.
   */
  children?: ReactNode
  className?: string
}

const DEFAULT_HINT: Record<CaptureMode, string> = {
  flanc: 'Encaixa el text del flanc dins de la guia',
  dibuix: 'Centra la banda de rodament: interior, centre i exterior',
}

/**
 * Marc d'enquadrament. La forma exacta depèn del protocol de l'equip de visió (FR-04).
 * Les cantonades del visor són grogues (escaneig); la resta de la guia, blanca.
 */
export function CaptureGuide({ mode, hint, children, className = '' }: CaptureGuideProps) {
  return (
    <figure className={`flex w-full flex-col overflow-hidden rounded-2xl bg-black ${className}`}>
      <div className="relative isolate aspect-[3/4] min-h-0 w-full flex-1 sm:aspect-[4/3]">
        <div className="absolute inset-0 -z-10">{children}</div>
        {!children && (
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_40%,#1c2027,#050607_70%)]" />
        )}

        <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full" aria-hidden>
          {/* Cantonades del visor */}
          {[
            'M24 60 V24 H60',
            'M240 24 H276 V60',
            'M276 340 V376 H240',
            'M60 376 H24 V340',
          ].map((d) => (
            <path key={d} d={d} fill="none" stroke="var(--color-rodi)" strokeOpacity={0.9} strokeWidth={2} strokeLinecap="round" />
          ))}

          {mode === 'flanc' ? (
            <g>
              {/* Pneumàtic vist de costat: anell exterior i llanta */}
              <circle cx={150} cy={200} r={130} fill="none" stroke="white" strokeOpacity={0.25} strokeWidth={1.5} />
              <circle cx={150} cy={200} r={80} fill="none" stroke="white" strokeOpacity={0.25} strokeWidth={1.5} />
              {/* Franja on hi ha el text del flanc */}
              <path
                d="M58 108 A130 130 0 0 1 242 108 L207 143 A80 80 0 0 0 93 143 Z"
                fill="white"
                fillOpacity={0.08}
                stroke="white"
                strokeWidth={1}
                strokeDasharray="7 5"
              />
              <text x={150} y={96} textAnchor="middle" fill="white" fontSize={12} fontWeight={600} fontFamily="var(--font-display)" letterSpacing={1}>
                Text del flanc
              </text>
            </g>
          ) : (
            <g>
              <rect x={45} y={56} width={210} height={236} rx={10} fill="white" fillOpacity={0.06} stroke="white" strokeWidth={1} strokeDasharray="7 5" />
              <line x1={115} y1={56} x2={115} y2={292} stroke="white" strokeOpacity={0.55} strokeDasharray="4 5" />
              <line x1={185} y1={56} x2={185} y2={292} stroke="white" strokeOpacity={0.55} strokeDasharray="4 5" />
              {[
                ['Interior', 80],
                ['Centre', 150],
                ['Exterior', 220],
              ].map(([t, x]) => (
                <text key={t} x={x} y={312} textAnchor="middle" fill="white" fontSize={12} fontWeight={600} fontFamily="var(--font-display)" letterSpacing={1}>
                  {t}
                </text>
              ))}
            </g>
          )}
        </svg>

      </div>
      {/* Sota el visor: no tapa les cantonades ni la foto */}
      <figcaption className="border-t border-white/10 bg-bg-2 px-4 py-3 text-center text-[13px] leading-[18px] text-fg-2">
        {hint ?? DEFAULT_HINT[mode]}
      </figcaption>
    </figure>
  )
}
