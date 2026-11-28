import { Camera, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { StatusBadge } from '../components/ui/StatusBadge'
import { VehicleViewer } from '../components/vehicle/VehicleViewer'
import { TireDetailPanel } from '../components/results/TireDetailPanel'
import { WHEEL_POSITIONS, type WheelId } from '../lib/wheel-positions'
import { CAPTURE_ORDER } from '../components/vehicle/capture-order'
import { ALL_PENDING, SIDEWALL_LABELS, zonesWith } from './visual-preview'

/** 3 · Pneumàtics. Visor amb les quatre rodes i la roda següent. */
export function TiresPage() {
  const navigate = useNavigate()
  // TODO(Laia): selecció a ui.store; estats per roda des dels selectors.
  const [selected, setSelected] = useState<WheelId | null>(null)
  const wheels = ALL_PENDING
  const done = 0
  const next: WheelId = CAPTURE_ORDER[0]
  // PROVISIONAL: la roda viatja com a paràmetre ?roda=; la Laia la passarà a ui.store.
  const goCapture = (id: WheelId) => navigate(`${ROUTES.capture}?roda=${id}`)

  return (
    <AppShell
      route="tires"
      headerAside={<span className="font-mono text-sm text-fg-2">{done}/4</span>}
      primary={
        <Button variant="primary" size="lg" icon={<Camera className="size-5" aria-hidden />} onClick={() => goCapture(next)}>
          Capturar {WHEEL_POSITIONS[next].label.toLowerCase()}
        </Button>
      }
    >
      <div className="mx-auto grid w-full max-w-5xl gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
        <div className="flex flex-col gap-3">
          <div className="h-[300px] rounded-2xl border border-line bg-bg-2 p-3 sm:h-[380px] lg:h-[520px]">
            <VehicleViewer wheels={wheels} selectedWheel={selected} onSelectWheel={setSelected} />
          </div>
          <div>
            <div className="mb-1 flex justify-between text-xs text-fg-2">
              <span>Rodes capturades</span>
              <span className="font-mono">{done}/4</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-line-2">
              <div className="h-full rounded-full bg-fg-2" style={{ width: `${(done / 4) * 100}%` }} />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <Card heading="Següent" highlight>
            <p className="font-display text-2xl font-semibold">{WHEEL_POSITIONS[next].label}</p>
            <p className="text-sm text-fg-2">Flanc i banda de rodament</p>
          </Card>

          <ul className="flex flex-col gap-2" aria-label="Ordre de captura">
            {CAPTURE_ORDER.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setSelected(id)}
                  className={`flex min-h-14 w-full items-center gap-3 rounded-xl border bg-surface px-3 text-left hover:bg-surface-2 ${
                    selected === id ? 'border-rodi' : 'border-line'
                  }`}
                >
                  <span className="w-7 font-mono text-sm font-bold">{id}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{WHEEL_POSITIONS[id].label}</span>
                  <StatusBadge status={wheels[id]} size="sm" />
                  <ChevronRight className="size-4 text-muted" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <TireDetailPanel
        open={selected !== null}
        onClose={() => setSelected(null)}
        wheel={selected}
        status={selected ? wheels[selected] : 'pendent'}
        zones={zonesWith('pendent')}
        sidewall={SIDEWALL_LABELS}
        actions={
          <Button variant="primary" block icon={<Camera className="size-4" aria-hidden />} onClick={() => selected && goCapture(selected)}>
            Capturar aquesta roda
          </Button>
        }
      />
    </AppShell>
  )
}
