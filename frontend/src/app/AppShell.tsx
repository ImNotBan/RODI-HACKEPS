import { ChevronLeft, FlaskConical } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ProgressSteps } from '../components/ui/ProgressSteps'
import { STEPS, prevRoute, routeDef, type RouteKey } from './routes'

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
  children: ReactNode
}

function Brand({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display font-bold tracking-[0.2em] ${size === 'lg' ? 'text-2xl' : 'text-[17px]'}`}>
      {/* Filet groc corporatiu: accent de marca en text, no és un logotip */}
      <span aria-hidden className="h-[0.9em] w-[3px] rounded-full bg-rodi" />
      <span>
        RODI <span className="font-semibold text-fg-2">VISION</span>
      </span>
    </span>
  )
}

/** Etiqueta visible: aquest prototip no mostra dades reals. */
function PrototypeTag({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-line-2 bg-surface/60 px-2 py-0.5 text-2xs font-medium whitespace-nowrap text-muted">
      <FlaskConical className="size-3" aria-hidden />
      {compact ? (
        <>
          Prototip<span className="sr-only"> · sense dades</span>
        </>
      ) : (
        'Prototip · sense dades'
      )}
    </span>
  )
}

/**
 * Capçalera, indicador de progrés i zona del botó principal.
 * Mòbil: capçalera a dalt i accions fixes a baix. Ordinador (≥ lg): rail lateral amb els passos.
 */
export function AppShell({ route, title, headerAside, primary, secondary, children }: AppShellProps) {
  const def = routeDef(route)
  const back = prevRoute(route)
  const heading = title ?? def.title
  const hasActions = Boolean(primary || secondary)

  return (
    <div className="flex min-h-dvh w-full xl:grid xl:grid-cols-[208px_minmax(0,1fr)]">
      {/* Rail lateral (ordinador) */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-line bg-gradient-to-b from-bg-2 to-bg p-5 xl:flex">
        <Link to="/" className="flex min-h-11 items-center rounded-lg" aria-label="Rodi Vision · inici">
          <Brand />
        </Link>
        {def.step >= 0 && <ProgressSteps steps={STEPS} current={def.step} orientation="vertical" />}
        <div className="mt-auto">
          <PrototypeTag />
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        {/* Capçalera */}
        <header className="glass sticky top-0 z-20 border-b border-line px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-3 sm:px-6 lg:px-8 xl:static xl:border-b-0 xl:bg-transparent xl:pt-6">
          <div className="flex min-h-11 items-center gap-2">
            {back ? (
              <Link
                to={back.path}
                aria-label={`Tornar a ${back.title}`}
                className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full text-fg-2 hover:bg-surface-2"
              >
                <ChevronLeft className="size-6" aria-hidden />
              </Link>
            ) : (
              <span className="xl:hidden">
                <Brand />
              </span>
            )}
            {route !== 'start' && (
              <h1 className="min-w-0 flex-1 truncate font-display text-[22px] leading-7 font-semibold sm:text-[26px] xl:text-[38px] xl:leading-10">
                {heading}
              </h1>
            )}
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {headerAside}
              <span className="xl:hidden">
                {/* A les pantalles interiors el títol té prioritat: l'etiqueta queda curta */}
                <PrototypeTag compact={route !== 'start'} />
              </span>
            </div>
          </div>
          {def.step >= 0 && (
            <div className="mt-2.5 flex items-center gap-3 xl:hidden">
              <div className="min-w-0 flex-1">
                <ProgressSteps steps={STEPS} current={def.step} />
              </div>
              <span className="num shrink-0 text-2xs text-muted sm:hidden" aria-hidden>
                {def.step + 1}/{STEPS.length}
              </span>
            </div>
          )}
        </header>

        {/* Cada pantalla munta el seu AppShell: l'entrada (240 ms) fa de transició entre pantalles */}
        <main className="min-w-0 flex-1 animate-page-in px-4 pt-5 pb-8 sm:px-6 lg:px-8 lg:py-7 xl:py-4">{children}</main>

        {/* Zona del botó principal */}
        {hasActions && (
          <footer className="glass no-print sticky bottom-0 z-20 border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pb-5">
            {/* Mòbil: el botó principal queda a baix de tot, a l'abast del polze */}
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-end">
              {secondary && (
                <div className="flex flex-wrap gap-2 [&>*]:flex-1 lg:flex-nowrap lg:[&>*]:flex-none">{secondary}</div>
              )}
              {primary && <div className="[&>*]:w-full lg:[&>*]:w-auto lg:[&>*]:min-w-64">{primary}</div>}
            </div>
          </footer>
        )}
      </div>
    </div>
  )
}
