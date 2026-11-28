import { ArrowRight, Camera, FileText, Plus, RotateCcw, RotateCw } from 'lucide-react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { StateMessage } from '../components/ui/StateMessage'
import { Vehicle2D } from '../components/vehicle/Vehicle2D'
import { useBackendHealth } from '../hooks/useBackendHealth'
import { useInspectionStore } from '../store/inspection.store'

import type { VisualStatus } from '../components/ui/status'
import type { WheelId } from '../lib/wheel-positions'

/** Il·lustració de portada: el cotxe sense cap estat (no són dades). */
const ILLUSTRATION: Record<WheelId, VisualStatus> = { DE: 'pendent', DD: 'pendent', PE: 'pendent', PD: 'pendent' }

const STEPS = [
  { icon: Camera, title: '4 pneumàtics', text: 'Flanc i dibuix de cada roda' },
  { icon: RotateCw, title: 'Volta 360°', text: 'Un vídeo al voltant del vehicle' },
  { icon: FileText, title: 'Informe', text: 'Per al client i per al taller' },
]

/** 1 · Inici. Una sola acció principal. */
export function StartPage() {
  const navigate = useNavigate()
  const startInspection = useInspectionStore((state) => state.startInspection)
  // Hi ha una inspecció en curs a la sessió (sessionStorage): es pot continuar.
  const hasSavedInspection = useInspectionStore((state) => state.startedAt !== null)
  const backend = useBackendHealth()

  /** Comença de zero: descarta les dades de l'anterior i buida la cua d'anàlisi. */
  const newInspection = () => {
    startInspection()
    navigate(ROUTES.vehicle)
  }

  return (
    <AppShell
      route="start"
      primary={
        <Button variant="primary" size="lg" icon={<Plus className="size-5" aria-hidden />} onClick={newInspection}>
          Nova inspecció
        </Button>
      }
    >
      <div className="mx-auto flex h-full max-w-5xl flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-center lg:gap-12 lg:py-10">
        <div className="order-2 flex flex-col gap-4 lg:order-1">
          <div className="flex flex-col gap-2.5">
            <p className="label-caps">Recepció del taller</p>
            <h1 className="font-display text-[44px] leading-[0.95] font-semibold sm:text-5xl lg:text-6xl">
              Inspecció
              <br />
              d'entrada
            </h1>
            <p className="max-w-md text-[15px] leading-[22px] text-fg-2">
              Fotografia els quatre pneumàtics, fes una volta de 360° al vehicle i obtén l'informe per al client.
            </p>
          </div>

          <ol className="panel flex max-w-md flex-col rounded-[var(--radius-card)]" aria-label="Passos de la inspecció">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li
                key={title}
                className={`flex min-h-14 items-center gap-3 px-4 py-2.5 ${i > 0 ? 'border-t border-line' : ''}`}
              >
                <span className="num w-5 shrink-0 text-xs text-muted">{String(i + 1).padStart(2, '0')}</span>
                <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line-2 bg-bg-2 text-fg-2" aria-hidden>
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-fg">{title}</span>
                  <span className="block truncate text-xs text-muted">{text}</span>
                </span>
              </li>
            ))}
          </ol>

          {backend.status === 'down' && (
            <StateMessage
              tone="error"
              title="No hi ha connexió amb el servidor d'anàlisi"
              className="max-w-md"
              action={
                <Button variant="secondary" icon={<RotateCcw className="size-4" aria-hidden />} onClick={backend.retry}>
                  Tornar a comprovar
                </Button>
              }
            >
              Les fotos no es podran analitzar fins que torni. Pots començar igualment i introduir les dades a mà.
            </StateMessage>
          )}

          {hasSavedInspection && (
            <button
              type="button"
              onClick={() => navigate(ROUTES.tires)}
              className="panel flex min-h-14 max-w-md items-center gap-3 rounded-[var(--radius-card)] px-4 text-left transition-[filter] duration-150 hover:brightness-110"
            >
              <span className="size-2 shrink-0 rounded-full bg-fg-2" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Inspecció en curs</span>
                <span className="block text-xs text-muted">Continuar on ho vas deixar</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-fg-2" aria-hidden />
            </button>
          )}
        </div>

        {/* Il·lustració estàtica: no cal carregar el 3D a la portada */}
        <div className="stage order-1 h-52 rounded-[var(--radius-stage)] p-2 sm:h-72 lg:order-2 lg:h-[460px]" aria-hidden>
          <Vehicle2D wheels={ILLUSTRATION} showLabels={false} />
        </div>
      </div>
    </AppShell>
  )
}
