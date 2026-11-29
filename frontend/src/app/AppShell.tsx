import { ChevronLeft } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { FLOW, nextSectionRoute, prevRoute, routeDef, type RouteKey } from './routes'
import { ThemeToggle } from './ThemeToggle'
import { BRAND_FOOTER, BRAND_NETWORK, BrandLogo, BrandPlate } from '../components/brand/BrandLogo'
import { Button } from '../components/ui/Button'
import { Toaster } from '../components/ui/Toast'
import { VehicleChip } from '../components/vehicle/VehicleChip'
import { useKeyboardInset } from '../hooks/useKeyboardInset'

interface AppShellProps {
  route: RouteKey
  /** Títol visible; per defecte, el de la ruta. */
  title?: string
  /** Acció secundària a la dreta de la capçalera (opcional). */
  headerAside?: ReactNode
  /** Botó principal (groc), a tota l'amplada a la barra inferior: a l'abast del polze. */
  primary?: ReactNode
  /** Accions secundàries (enllaços o botons discrets), a sobre del botó principal. */
  secondary?: ReactNode
  /** Permet deixar aquesta secció incompleta i avançar. No modifica l'estat de la inspecció. */
  skippable?: boolean
  /** Text visible de l'acció de salt; per defecte, «Saltar secció». */
  skipLabel?: string
  /** Efecte local necessari abans de navegar, com iniciar una inspecció encara no creada. */
  onSkip?: () => void
  /**
   * Escena a pantalla completa: el contingut ocupa tot l'espai entre la capçalera i la barra
   * d'accions, sense marges ni desplaçament (el cotxe 3D és el fons i els panells hi suren).
   */
  immersive?: boolean
  children: ReactNode
}

/** Marca en text. El filet groc és un accent tipogràfic, no un logotip. */
export function Brand({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display font-bold tracking-[0.24em] ${className}`}>
      <span aria-hidden className="h-[0.95em] w-[3px] rounded-full bg-rodi" />
      <span>
        RODI <span className="font-medium text-fg-2">VISION</span>
      </span>
    </span>
  )
}

/**
 * Última pantalla del flux que s'ha mostrat: decideix si la nova entra des de la dreta
 * (avançar) o des de l'esquerra (tornar enrere). Fora de React perquè sobrevisqui al canvi de pàgina.
 */
let lastFlowIndex = -1

/**
 * Enrere de la capçalera = enrere del sistema. Si hi ha historial dins de l'app, es torna
 * enrere de veritat (el gest del mòbil i el botó fan el mateix i no es duplica cap entrada);
 * si s'ha entrat directament a la pantalla, es va a l'anterior del flux sense afegir-ne cap.
 * Les dades no es perden: són a l'store (sessionStorage).
 */
export function useFlowBack(route: RouteKey) {
  const navigate = useNavigate()
  const back = prevRoute(route)
  return () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else if (back) navigate(back.path, { replace: true })
  }
}

/** Progrés del flux: línia fina de 7 segments; el segment actual s'omple en arribar-hi. */
function FlowLine({ index }: { index: number }) {
  return (
    <ol aria-label="Progrés de la inspecció" className="grid grid-cols-7 gap-1">
      {FLOW.map((r, i) => (
        <li key={r.key} aria-current={i === index ? 'step' : undefined} className="min-w-0">
          <span aria-hidden className="block h-[2px] overflow-hidden rounded-full bg-line-2">
            {i <= index && (
              <span
                className={`block h-full origin-left rounded-full ${
                  i === index ? 'animate-fill bg-rodi motion-reduce:animate-none' : 'bg-fg-2/55'
                }`}
              />
            )}
          </span>
          <span className="sr-only">
            {`Pas ${i + 1} de ${FLOW.length}: ${r.title}`}
            {i === index ? ' (pantalla actual)' : i < index ? ' (fet)' : ''}
          </span>
        </li>
      ))}
    </ol>
  )
}

/**
 * Estructura de cada pantalla, pensada per al mòbil i amb una sola mà:
 * - capçalera compacta (56 px): enrere a l'esquerra, títol al centre, acció secundària a la dreta
 *   i la línia de progrés a sota; respecta el notch (safe-area-inset-top);
 * - contingut desplaçable amb 16 px de marge lateral;
 * - barra d'accions fixa a baix amb el botó principal a tota l'amplada; respecta la zona del
 *   gest d'inici (safe-area-inset-bottom) i puja amb el teclat (--kb).
 * A l'ordinador és el mateix flux, centrat i amb una amplada màxima.
 */
export function AppShell({
  route,
  title,
  headerAside,
  primary,
  secondary,
  skippable = false,
  skipLabel = 'Saltar secció',
  onSkip,
  immersive = false,
  children,
}: AppShellProps) {
  useKeyboardInset()
  const navigate = useNavigate()
  const location = useLocation()
  const def = routeDef(route)
  const skipDestination = skippable ? nextSectionRoute(route) : undefined
  const heading = title ?? def.title
  const skippedFrom = (
    location.state as {
      sectionSkippedFrom?: { path: string; title: string }
    } | null
  )?.sectionSkippedFrom
  const back = skippedFrom ?? prevRoute(route)
  const flowBack = useFlowBack(route)
  const goBack = () => {
    if (skippedFrom) navigate(skippedFrom.path, { replace: true })
    else flowBack()
  }
  const index = FLOW.findIndex((r) => r.key === route)
  const hasActions = Boolean(primary || secondary || skipDestination)
  const isStart = route === 'start'

  const skip = () => {
    if (!skipDestination) return
    onSkip?.()
    navigate(skipDestination.path, {
      state: {
        sectionSkippedFrom: {
          path: `${location.pathname}${location.search}`,
          title: heading,
        },
      },
    })
  }

  // Direcció de l'entrada: es calcula un sol cop en muntar la pantalla.
  const [entry] = useState(() => {
    const backwards = lastFlowIndex > index
    lastFlowIndex = index
    return backwards ? 'animate-page-back' : 'animate-page-in'
  })

  return (
    <div className={`flex w-full flex-col ${immersive ? 'h-dvh overflow-hidden' : 'min-h-dvh'}`}>
      <header
        className={`sticky top-0 z-30 px-2 pt-[env(safe-area-inset-top)] sm:px-4 ${
          isStart ? 'bg-rodi text-rodi-ink [&_button]:!text-rodi-ink' : 'glass border-b border-line/70'
        }`}
      >
        {/* Edmon: a la portada, franja superior groga amb el logotip, com el web de Rodi */}
        <div className="relative mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-1">
          {back ? (
            <Link
              to={back.path}
              onClick={(event) => {
                event.preventDefault()
                goBack()
              }}
              aria-label={`Tornar a ${back.title}`}
              className="pressable -mr-1 grid size-11 shrink-0 place-items-center rounded-full text-fg"
            >
              <ChevronLeft className="size-6" aria-hidden />
            </Link>
          ) : isStart ? (
            <BrandPlate width={184} className="-ml-2 self-stretch sm:-ml-4" />
          ) : (
            <span className="size-11 shrink-0" aria-hidden />
          )}
          {!isStart && (
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 text-fg-2">
              <BrandLogo width={147} />
              <h1
                tabIndex={-1}
                data-page-heading
                className="flex min-w-0 items-center gap-2 font-display text-[16px] leading-5 font-semibold tracking-[0.03em] text-fg uppercase min-[430px]:text-[18px]"
              >
                {/* Pas actual en un bloc groc tallat en diagonal */}
                <span className="cut-r shrink-0 bg-rodi py-px pr-3 pl-1.5 text-[15px] font-bold text-rodi-ink">
                  <span className="sr-only">Pas </span>
                  {index + 1}
                  <span className="opacity-60">/{FLOW.length}</span>
                </span>
                <span className="min-w-0 truncate">{heading}</span>
              </h1>
            </div>
          )}
          <div className="flex shrink-0 items-center">
            {headerAside}
            {index >= 2 && <VehicleChip />}
            <ThemeToggle />
          </div>
        </div>
        {isStart && <div aria-hidden className="hazard -mx-2 h-2 sm:-mx-4" />}
        {!isStart && (
          <div className="mx-auto w-full max-w-6xl px-2 pb-2">
            <FlowLine index={index} />
          </div>
        )}
      </header>

      <Toaster />

      <main
        tabIndex={-1}
        data-page-focus
        className={
          immersive
            ? `relative min-h-0 flex-1 overflow-hidden ${entry} motion-reduce:animate-none`
            : `mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 pt-5 pb-8 sm:px-6 lg:px-8 lg:pt-8 ${entry} motion-reduce:animate-none`
        }
      >
        {children}
        {!immersive && (
          <p className="no-print mt-12 text-center text-[11px] tracking-[0.14em] text-muted uppercase">{BRAND_FOOTER}</p>
        )}
      </main>

      {hasActions && (
        <footer
          className="glass no-print sticky z-30 border-t border-line/70 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8"
          style={{ bottom: 'var(--kb, 0px)' }}
        >
          <div className="mx-auto flex w-full max-w-lg flex-col gap-2 lg:max-w-6xl lg:flex-row lg:items-center lg:justify-end">
            {(secondary || skipDestination) && (
              <div className="flex flex-wrap justify-center gap-2 [&>*]:flex-1 lg:flex-nowrap lg:[&>*]:flex-none">
                {secondary}
                {skipDestination && (
                  <Button
                    variant="ghost"
                    onClick={skip}
                    aria-label={`${skipLabel}. Anar a ${skipDestination.title}`}
                    className="whitespace-nowrap"
                  >
                    {skipLabel}
                  </Button>
                )}
              </div>
            )}
            {primary && <div className="[&>*]:w-full lg:[&>*]:w-auto lg:[&>*]:min-w-72">{primary}</div>}
            {isStart && (
              <p className="pt-1 text-center text-[11px] font-semibold tracking-[0.16em] text-muted uppercase lg:hidden">{BRAND_NETWORK}</p>
            )}
          </div>
        </footer>
      )}
    </div>
  )
}
