import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { FLOW, nextSectionRoute, prevRoute, routeDef, type RouteKey } from './routes'
import { ThemeToggle } from './ThemeToggle'
import { Button } from '../components/ui/Button'

interface AppShellProps {
  route: RouteKey
  /** Títol visible; per defecte, el de la ruta. */
  title?: string
  /** Element a la dreta de la capçalera (p. ex. «0/4»). */
  headerAside?: ReactNode
  /** Botó principal (groc), a l'abast del polze al mòbil. */
  primary?: ReactNode
  /** Accions secundàries, al costat o a sobre del botó principal. */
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

/** Progrés del flux: una línia fina de 7 segments (una per pantalla). */
function FlowLine({ index }: { index: number }) {
  return (
    <ol aria-label="Progrés de la inspecció" className="grid grid-cols-7 gap-1">
      {FLOW.map((r, i) => (
        <li key={r.key} aria-current={i === index ? 'step' : undefined} className="min-w-0">
          <span
            aria-hidden
            className={`block h-[2px] rounded-full transition-colors duration-300 ${
              i === index ? 'bg-rodi' : i < index ? 'bg-fg-2/60' : 'bg-line-2'
            }`}
          />
          <span className="sr-only">
            {r.title}
            {i === index ? ' (pantalla actual)' : i < index ? ' (pantalla anterior)' : ''}
          </span>
        </li>
      ))}
    </ol>
  )
}

/**
 * Capçalera mínima (marca, pas actual i progrés), contingut i barra de l'acció principal.
 * Mòbil: l'acció principal queda fixa a baix, a l'abast del polze.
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
  const index = FLOW.findIndex((r) => r.key === route)
  const hasActions = Boolean(primary || secondary || skipDestination)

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

  return (
    <div className={`flex w-full flex-col ${immersive ? 'h-dvh overflow-hidden' : 'min-h-dvh'}`}>
      <header className="glass sticky top-0 z-30 border-b border-line/70 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-6 lg:px-8">
        <div className="mx-auto flex min-h-14 w-full max-w-6xl items-center gap-2">
          {back && (
            <Link
              to={back.path}
              aria-label={`Tornar a ${back.title}`}
              className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-full text-fg-2 transition-colors duration-200 hover:bg-surface-2 hover:text-fg"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </Link>
          )}
          <div className="flex min-w-0 flex-1 items-baseline gap-3">
            <Link to="/" aria-label="Rodi Vision · inici" className={`shrink-0 text-[13px] ${route === 'start' ? '' : 'hidden sm:inline-flex'}`}>
              <Brand />
            </Link>
            {route !== 'start' && (
              <>
                <span aria-hidden className="hidden h-3 w-px bg-line-2 sm:block" />
                <h1 className="min-w-0 truncate font-display text-lg leading-6 font-semibold tracking-[0.04em]">{heading}</h1>
              </>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {headerAside}
            {index > 0 && (
              <span className="num text-xs text-muted" aria-hidden>
                {String(index + 1).padStart(2, '0')}
                <span className="text-line-2">/</span>
                {String(FLOW.length).padStart(2, '0')}
              </span>
            )}
            <ThemeToggle />
          </div>
        </div>
        <div className="mx-auto w-full max-w-6xl pb-2.5">{index > 0 ? <FlowLine index={index} /> : <div className="h-[2px]" />}</div>
      </header>

      {/* Cada pantalla munta el seu AppShell: l'entrada (240 ms) fa de transició entre pantalles */}
      <main
        className={
          immersive
            ? 'relative min-h-0 flex-1 animate-page-in overflow-hidden'
            : 'mx-auto w-full max-w-6xl min-w-0 flex-1 animate-page-in px-4 pt-6 pb-10 sm:px-6 lg:px-8 lg:pt-10'
        }
      >
        {children}
      </main>

      {hasActions && (
        <footer className="glass no-print sticky bottom-0 z-30 border-t border-line/70 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 lg:flex-row lg:items-center lg:justify-end">
            {(secondary || skipDestination) && (
              <div className="flex flex-wrap gap-2 [&>*]:flex-1 lg:flex-nowrap lg:[&>*]:flex-none">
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
            {primary && <div className="[&>*]:w-full lg:[&>*]:w-auto lg:[&>*]:min-w-64">{primary}</div>}
          </div>
        </footer>
      )}
    </div>
  )
}
