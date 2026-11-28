import { ChevronRight, CircleDot, FileText, Plus, RotateCcw, ScanLine } from 'lucide-react'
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

/** Què inclou el servei (sense xifres de resultats: només el que fa l'eina). */
const FACTS = [
  { icon: CircleDot, label: '4 rodes' },
  { icon: ScanLine, label: 'Flanc i dibuix' },
  { icon: FileText, label: 'Informe PDF' },
]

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
      {/* Fons: gradient radial molt suau i el cotxe 3D protagonista (quiet amb reduced-motion) */}
      <div className="tread-bg absolute inset-0 bg-[radial-gradient(70%_45%_at_50%_48%,rgb(150_152_158/0.10),transparent_70%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-[24%] h-[46%] [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_78%,transparent)] sm:[mask-image:linear-gradient(to_right,transparent,black_12%)] sm:inset-y-0 sm:top-0 sm:left-[38%] sm:h-auto" aria-hidden>
        <VehicleViewer key={theme} wheels={ILLUSTRATION} showLabels={false} ambient />
      </div>

      <div className="relative mx-auto flex h-full w-full max-w-6xl flex-col px-5 pt-1 pb-4 sm:justify-center sm:px-10">
        {/* Edmon: titular condensat gran, com el logotip; el cotxe queda al mig com a protagonista */}
        <div className="flex max-w-md flex-col pt-4 sm:pt-0">
          <p className="font-display text-[15px] font-bold tracking-[0.22em] text-rodi uppercase">Rodi Vision</p>
          <h1 className="mt-1 font-display text-[clamp(44px,13vw,84px)] leading-[0.88] font-bold tracking-[0.005em] uppercase">
            Inspecció de pneumàtics
          </h1>
        </div>

        <div className="mt-auto flex max-w-md flex-col sm:mt-6">
          <p className="mt-3 text-[16px] leading-6 text-fg-2">Les quatre rodes mesurades i l'informe per al client, abans que el cotxe entri al taller.</p>
          <ul className="mt-5 grid grid-cols-3 border-y border-line/80 py-3" aria-label="Què inclou">
            {FACTS.map(({ icon: Icon, label }, i) => (
              <li key={label} className={`flex min-w-0 flex-col gap-1.5 ${i > 0 ? 'border-l border-line/80 pl-3' : ''}`}>
                <Icon className="size-4 text-fg-2" aria-hidden />
                <span className="text-[11px] leading-4 font-semibold tracking-[0.08em] text-muted uppercase">{label}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-4 flex w-full max-w-md flex-col gap-3 empty:hidden">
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
