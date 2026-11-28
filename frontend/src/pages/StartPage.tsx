import { Plus } from 'lucide-react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { VehicleViewer } from '../components/vehicle/VehicleViewer'
import { useInspectionStore } from '../store/inspection.store'

import type { VisualStatus } from '../components/ui/status'
import type { WheelId } from '../lib/wheel-positions'

/** Il·lustració de portada: el cotxe sense cap estat (no són dades). */
const ILLUSTRATION: Record<WheelId, VisualStatus> = { DE: 'pendent', DD: 'pendent', PE: 'pendent', PD: 'pendent' }

/** 1 · Inici. Una sola acció principal. */
export function StartPage() {
  const navigate = useNavigate()
  const startInspection = useInspectionStore((state) => state.startInspection)
  // Hi ha una inspecció en curs a la sessió (sessionStorage): es pot continuar.
  const hasSavedInspection = useInspectionStore((state) => state.startedAt !== null)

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
        <div className="order-2 flex flex-col gap-3 lg:order-1">
          <p className="text-xs font-semibold tracking-[0.2em] text-muted uppercase">Recepció del taller</p>
          <h1 className="font-display text-4xl leading-[0.95] font-semibold sm:text-5xl lg:text-6xl">
            Inspecció d'entrada
          </h1>
          <p className="max-w-md text-fg-2">
            Fotografia els quatre pneumàtics, fes una volta de 360° al vehicle i obtén l'informe per al client.
          </p>
          <ol className="mt-2 grid max-w-md grid-cols-3 gap-2 text-center text-xs text-fg-2">
            {['4 pneumàtics', 'Volta 360°', 'Informe'].map((s, i) => (
              <li key={s} className="rounded-xl border border-line bg-surface px-2 py-3">
                <span className="block font-display text-xl font-semibold text-fg">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>

          {hasSavedInspection && (
            <Card highlight heading="Inspecció en curs" className="mt-2 max-w-md">
              <Button variant="secondary" block onClick={() => navigate(ROUTES.tires)}>
                Continuar on ho vas deixar
              </Button>
            </Card>
          )}
        </div>

        {/* Il·lustració estàtica: no cal carregar el 3D a la portada */}
        <div className="order-1 h-56 sm:h-72 lg:order-2 lg:h-[460px]" aria-hidden>
          <VehicleViewer wheels={ILLUSTRATION} showLabels={false} />
        </div>
      </div>
    </AppShell>
  )
}
