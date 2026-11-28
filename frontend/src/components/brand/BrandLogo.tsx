/**
 * Marca de Rodi Motor Services.
 *
 * TODO(Edmon): quan tinguem el logotip oficial amb permís, desar-lo a src/assets/brand/rodi-logo.svg
 * (i la versió en blanc si n'hi ha) i substituir el text per <img>, sense deformar-lo ni
 * recolorir-lo i respectant l'espai de protecció. No es descarrega de cap web.
 */
interface BrandLogoProps {
  /** lg: portada · md: informe · sm: capçalera de l'app. */
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const SIZE = {
  sm: { name: 'text-[11px] tracking-[0.2em]', sub: 'text-[8px] tracking-[0.3em]', bar: 'h-[18px]' },
  md: { name: 'text-[15px] tracking-[0.2em]', sub: 'text-[9.5px] tracking-[0.32em]', bar: 'h-6' },
  lg: { name: 'text-[20px] tracking-[0.22em]', sub: 'text-[11px] tracking-[0.34em]', bar: 'h-8' },
}

/** Marca tipogràfica provisional: «RODI» amb un filet groc i «MOTOR SERVICES» a sota. */
export function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  const s = SIZE[size]
  return (
    <span className={`inline-flex items-center gap-2 leading-none ${className}`} role="img" aria-label="Rodi Motor Services">
      <span aria-hidden className={`w-[3px] shrink-0 rounded-full bg-rodi ${s.bar}`} />
      <span aria-hidden className="flex flex-col gap-[3px]">
        <span className={`font-display font-bold ${s.name}`}>RODI</span>
        <span className={`font-semibold text-current opacity-60 ${s.sub}`}>MOTOR SERVICES</span>
      </span>
    </span>
  )
}

/** Variant d'una línia per a la capçalera de l'app. */
export function BrandLogoInline({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 leading-none ${className}`} role="img" aria-label="Rodi Motor Services">
      <span aria-hidden className="h-2.5 w-[2px] rounded-full bg-rodi" />
      <span aria-hidden className="text-[10px] font-semibold tracking-[0.18em]">
        <span className="font-display text-[11px] font-bold">RODI</span> <span className="opacity-60">MOTOR SERVICES</span>
      </span>
    </span>
  )
}

/** Línia de peu discreta per a totes les pantalles i documents. */
export const BRAND_FOOTER = 'Rodi Vision · Rodi Motor Services'
