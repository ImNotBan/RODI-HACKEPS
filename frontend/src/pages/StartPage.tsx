import { ChevronRight, Plus, RotateCcw } from 'lucide-react'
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

/** 1 · Inici. Portada: marca, una frase i una sola acció principal; la demo, com a secundària. */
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

  /** Mode demo: carrega la inspecció simulada del backend i obre els pneumàtics. */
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
        <Button variant="link" loading={demo === 'loading'} onClick={() => void openDemo()}>
          {demo === 'loading' ? 'Carregant la demo…' : 'Veure una demo'}
        </Button>
      }
    >
      {/* Fons: el cotxe 3D, quiet o girant molt lentament (quiet amb prefers-reduced-motion) */}
      <div className="scene-bg absolute inset-0" />
      <div
        className="pointer-events-none absolute inset-x-0 top-[30%] bottom-0 sm:top-0 sm:left-[30%]"
        aria-hidden
      >
        <VehicleViewer key={theme} wheels={ILLUSTRATION} showLabels={false} ambient />
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-bg via-bg/10 to-bg/80 sm:bg-gradient-to-r sm:from-bg sm:via-bg/30 sm:to-transparent"
      />

      <div className="relative mx-auto flex h-full w-full max-w-6xl flex-col px-6 pt-4 pb-5 sm:justify-center sm:px-10">
        <div className="flex flex-col">
          <h1 className="font-display text-[56px] leading-[0.9] font-bold tracking-[0.04em] sm:text-[84px]">
            RODI
            <br />
            VISION
          </h1>
          <span aria-hidden className="mt-4 h-[2px] w-10 rounded-full bg-rodi" />
          <p className="mt-4 text-[11px] font-semibold tracking-[0.24em] text-muted uppercase">per a Rodi Motor Services</p>
          <p className="mt-6 max-w-xs text-[17px] leading-6 text-fg-2">Inspecció dels quatre pneumàtics, amb informe, en menys de tres minuts.</p>
        </div>

        <div className="mt-auto flex w-full max-w-sm flex-col gap-3 sm:mt-10">
          {hasSavedInspection && (
            <button
              type="button"
              onClick={() => navigate(ROUTES.tires)}
              className="glass-panel pressable flex min-h-14 items-center gap-3 rounded-[var(--radius-card)] px-4 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">Continuar la inspecció</span>
                <span className="block text-xs text-muted">La que tens a mig fer en aquest dispositiu</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-fg-2" aria-hidden />
            </button>
          )}
          {backend.status === 'down' && (
            <StateMessage
              tone="error"
              title="Sense connexió amb el servidor d'anàlisi"
              action={
                <Button variant="secondary" icon={<RotateCcw className="size-4" aria-hidden />} onClick={backend.retry}>
                  Tornar a comprovar
                </Button>
              }
            >
              Pots començar igualment i introduir les mesures a mà.
            </StateMessage>
          )}
          {demo === 'error' && backend.status !== 'down' && (
            <StateMessage tone="error" title="No s'ha pogut carregar la demo">
              Comprova que el servidor està en marxa i torna-ho a provar.
            </StateMessage>
          )}
        </div>
      </div>
    </AppShell>
  )
}
