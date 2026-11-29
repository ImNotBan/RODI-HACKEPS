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
  // Mai més ample que el seu contenidor: en mòbils estrets (320 px) s'encongeix mantenint la
  // proporció, en lloc de quedar a sota de la matrícula de la capçalera.
  const fluid = { width: '100%', height: 'auto' }
  return (
    <span
      role="img"
      aria-label={LABEL}
      className={`brand-swap inline-block max-w-full leading-none ${className}`}
      style={{ width: w, aspectRatio: `${LOGO_WIDTH} / ${LOGO_HEIGHT}` }}
    >
      <img src={logoOnDark} alt="" width={w} height={h} style={fluid} className="brand-on-dark block" />
      <img src={logoOnLight} alt="" width={w} height={h} style={fluid} className="brand-on-light hidden" />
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

/** Logotip sobre la placa grafit amb tall diagonal: per posar-lo sobre el groc (franges de marca). */
export function BrandPlate({ width = 184, className = '' }: { width?: number; className?: string }) {
  return (
    <span className={`brand-plate ${className}`}>
      <BrandLogo width={width} />
    </span>
  )
}

/** Peu de la portada. */
export const BRAND_NETWORK = 'Rodi Motor Services · Xarxa de tallers'

/** Línia de peu discreta per a totes les pantalles i documents. */
export const BRAND_FOOTER = 'Rodi Vision · Rodi Motor Services'
