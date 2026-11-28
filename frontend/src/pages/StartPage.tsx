import { ArrowRight, Play, Plus, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { StateMessage } from '../components/ui/StateMessage'
import { VehicleViewer } from '../components/vehicle/VehicleViewer'
import { useBackendHealth } from '../hooks/useBackendHealth'
import { getMockInspection } from '../services/inspection.service'
import { useInspectionStore } from '../store/inspection.store'

import type { VisualStatus } from '../components/ui/status'
import type { WheelId } from '../lib/wheel-positions'
import { useTheme } from '../hooks/useTheme'

/** Fons de portada: el cotxe sense cap estat (no són dades). */
const ILLUSTRATION: Record<WheelId, VisualStatus> = { DE: 'pendent', DD: 'pendent', PE: 'pendent', PD: 'pendent' }

const STEPS = ['4 pneumàtics', 'Volta 360°', 'Informe']

/** 1 · Inici. Portada amb una sola acció principal i, com a secundària, la demo. */
export function StartPage() {
  const { theme } = useTheme()
  const navigate = useNavigate()
  const startInspection = useInspectionStore((state) => state.startInspection)
  const loadDemoInspection = useInspectionStore((state) => state.loadDemoInspection)
  // Hi ha una inspecció en curs a la sessió (sessionStorage): es pot continuar.
  const hasSavedInspection = useInspectionStore((state) => state.startedAt !== null)
  const [demo, setDemo] = useState<'idle' | 'loading' | 'error'>('idle')
  const backend = useBackendHealth()

  /** Comença de zero: descarta les dades de l'anterior i buida la cua d'anàlisi. */
  const newInspection = () => {
    startInspection()
    navigate(ROUTES.vehicle)
  }

  /** Mode demo (Edmon): carrega la inspecció simulada del backend i obre els pneumàtics. */
  const openDemo = async () => {
    setDemo('loading')
    try {
      loadDemoInspection(await getMockInspection())
      navigate(ROUTES.tires)
    } catch {
      setDemo('error')
    }
  }

  return (
    <AppShell
      route="start"
      immersive
      primary={
        <Button variant="primary" size="lg" icon={<Plus className="size-5" aria-hidden />} onClick={newInspection}>
          Nova inspecció
        </Button>
      }
      secondary={
        <Button
          variant="secondary"
          icon={<Play className="size-4" aria-hidden />}
          onClick={() => void openDemo()}
          disabled={demo === 'loading'}
          className="min-h-12"
        >
          {demo === 'loading' ? 'Carregant la demo…' : 'Veure una demo'}
        </Button>
      }
    >
      {/* Fons: el cotxe 3D girant lentament (quiet amb prefers-reduced-motion) */}
      <div className="scene-bg absolute inset-0" />
      <div className="pointer-events-none absolute inset-x-0 top-[22%] bottom-0 [mask-image:linear-gradient(to_bottom,transparent,black_18%)] sm:top-0 sm:left-[22%] sm:[mask-image:linear-gradient(to_right,transparent,black_22%)]" aria-hidden>
        <VehicleViewer key={theme} wheels={ILLUSTRATION} showLabels={false} ambient />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-b from-bg/90 via-transparent to-bg/70 sm:bg-gradient-to-r sm:from-bg/95 sm:via-bg/40 sm:to-transparent" />

      <div className="relative mx-auto flex h-full w-full max-w-6xl flex-col px-5 pt-8 pb-6 sm:justify-center sm:px-8 lg:px-10">
        <p className="label-caps">Recepció del taller · Rodi Motor Services</p>
        <h1 className="mt-3 font-display text-[60px] leading-[0.86] font-semibold sm:text-[84px] lg:text-[104px]">
          Inspecció
          <br />
          d'entrada
        </h1>
        <p className="mt-4 max-w-sm text-[15px] leading-[22px] text-fg-2">
          Pneumàtics, carrosseria i informe per al client en menys de tres minuts.
        </p>
        <ol className="mt-5 flex flex-wrap gap-x-4 gap-y-1" aria-label="Passos de la inspecció">
          {STEPS.map((step, i) => (
            <li key={step} className="flex items-center gap-2 text-xs text-muted">
              <span className="num text-fg-2">{String(i + 1).padStart(2, '0')}</span>
              {step}
            </li>
          ))}
        </ol>

        <div className="mt-auto flex max-w-sm flex-col gap-3 sm:mt-10">
          {hasSavedInspection && (
            <button
              type="button"
              onClick={() => navigate(ROUTES.tires)}
              className="glass-panel flex min-h-14 items-center gap-3 rounded-[var(--radius-card)] px-4 text-left transition-[filter] duration-200 hover:brightness-125"
            >
              <span className="size-2 shrink-0 rounded-full bg-fg-2" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Inspecció en curs</span>
                <span className="block text-xs text-muted">Continuar on ho vas deixar</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-fg-2" aria-hidden />
            </button>
          )}
          {backend.status === 'down' && (
            <StateMessage
              tone="error"
              title="No hi ha connexió amb el servidor d'anàlisi"
              action={
                <Button variant="secondary" icon={<RotateCcw className="size-4" aria-hidden />} onClick={backend.retry}>
                  Tornar a comprovar
                </Button>
              }
            >
              Les fotos no es podran analitzar fins que torni. Pots començar igualment i introduir les dades a mà.
            </StateMessage>
          )}
          {demo === 'error' && backend.status !== 'down' && (
            <StateMessage tone="error" title="No s'ha pogut carregar la demo">
              Comprova que el backend està en marxa i torna-ho a provar.
            </StateMessage>
          )}
        </div>
      </div>
    </AppShell>
  )
}
