/**
 * Marca de Rodi Motor Services. Un sol component perquè tota l'app faci servir el mateix logotip.
 *
 * El PNG original fa 368×25 (src/assets/brand/SOURCE.txt): mai s'amplia, només es mostra a mida
 * original o més petit i sempre amb la mateixa proporció. «RODI» és groc #FFDF00 i «MOTOR SERVICES»
 * blanc; per a fons blancs hi ha la versió derivada amb «MOTOR SERVICES» en gris fosc.
 */
import logoOnDark from '../../assets/brand/rodi-logo.png'
import logoOnLight from '../../assets/brand/rodi-logo-onlight.png'

const LOGO_WIDTH = 368
const LOGO_HEIGHT = 25
const LABEL = 'Rodi Motor Services'

export type BrandLogoVariant = 'full' | 'compact' | 'onLight'

interface BrandLogoProps {
  /**
   * full: PNG per a fons fosc; amb el tema clar i en imprimir passa sol a la versió gris.
   * onLight: sempre la versió per a fons blanc.
   * compact: la «R» vectorial, per a espais molt petits.
   */
  variant?: BrandLogoVariant
  /** Amplada en px del PNG (màxim 368, la mida original). Per a compact, la mida del quadrat. */
  width?: number
  className?: string
}

export function BrandLogo({ variant = 'full', width = LOGO_WIDTH, className = '' }: BrandLogoProps) {
  if (variant === 'compact') return <BrandMark size={width} className={className} />

  const w = Math.min(width, LOGO_WIDTH)
  const h = Math.round((w * LOGO_HEIGHT) / LOGO_WIDTH * 100) / 100
  const style = { width: w, height: h }

  if (variant === 'onLight') {
    return <img src={logoOnLight} alt={LABEL} width={w} height={h} style={style} className={`block max-w-none ${className}`} />
  }
  return (
    <span role="img" aria-label={LABEL} className={`brand-swap inline-block shrink-0 leading-none ${className}`} style={style}>
      <img src={logoOnDark} alt="" width={w} height={h} style={style} className="brand-on-dark block max-w-none" />
      <img src={logoOnLight} alt="" width={w} height={h} style={style} className="brand-on-light hidden max-w-none" />
    </span>
  )
}

/** «R» de Rodi en vector (la mateixa geometria que el favicon), groc de marca. */
export function BrandMark({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="112 96 290 325" width={size} height={size} role="img" aria-label={LABEL} className={`shrink-0 text-rodi ${className}`}>
      <path fill="currentColor" d="M128 112h72v293h-72z" />
      <path
        fill="currentColor"
        d="M215 112H298A76.5 76.5 0 0 1 318 262L386 405H302L240 265H215V232H290A24 24 0 0 0 290 184H215Z"
      />
    </svg>
  )
}

/**
 * Logotip compost amb text i fonts locals (Barlow Condensed), per mostrar-lo gran a la portada
 * sense ampliar el PNG. Imita el logotip: una línia, majúscules estretes i molt gruixudes.
 */
export function BrandWordmark({ className = '' }: { className?: string }) {
  return (
    <p className={`brand-wordmark ${className}`} role="img" aria-label={LABEL}>
      <span aria-hidden className="brand-wordmark-rodi">RODI</span>
      <span aria-hidden> MOTOR SERVICES</span>
    </p>
  )
}

/** Línia de peu discreta per a totes les pantalles i documents. */
export const BRAND_FOOTER = 'Rodi Vision · Rodi Motor Services'
