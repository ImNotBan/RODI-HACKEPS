import { ArrowRight, Camera, ChevronRight, Pencil } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { StatusBadge } from '../components/ui/StatusBadge'
import { VehicleViewer } from '../components/vehicle/VehicleViewer'
import { TireDetailPanel } from '../components/results/TireDetailPanel'
import { CorrectionSheet } from '../components/forms/CorrectionSheet'
import { WHEEL_IDS, WHEEL_POSITIONS, type WheelId } from '../lib/wheel-positions'
import { CAPTURE_ORDER } from '../components/vehicle/capture-order'
import { useClosePanelOnLeave } from '../hooks/useClosePanelOnLeave'
import {
  errorMessage,
  nextUncapturedWheel,
  sidewallFieldsVisual,
  treadZonesVisual,
  useWheelViews,
  wheelStatuses,
} from '../store/selectors'
import { useUiStore } from '../store/ui.store'

/** 3 · Pneumàtics. Visor amb les quatre rodes i la roda següent. */
export function TiresPage() {
  const navigate = useNavigate()
  useClosePanelOnLeave()

  const views = useWheelViews()
  const wheels = wheelStatuses(views)
  const done = WHEEL_IDS.filter((id) => views[id].captured).length
  const next = nextUncapturedWheel(views, CAPTURE_ORDER)

  const { selectedWheelId, openPanel, viewMode, selectWheel, closePanel, setViewMode, toggleViewMode } = useUiStore()
  const selected = openPanel === 'wheel' ? selectedWheelId : null
  const [correcting, setCorrecting] = useState<WheelId | null>(null)

  // La roda viatja com a ?roda=: sobreviu a un refresc i funciona amb el botó enrere.
  const goCapture = (id: WheelId) => {
    closePanel()
    navigate(`${ROUTES.capture}?roda=${id}`)
  }

  return (
    <AppShell
      route="tires"
      headerAside={<span className="font-mono text-sm text-fg-2">{done}/4</span>}
      primary={
        next ? (
          <Button variant="primary" size="lg" icon={<Camera className="size-5" aria-hidden />} onClick={() => goCapture(next)}>
            Capturar {WHEEL_POSITIONS[next].label.toLowerCase()}
          </Button>
        ) : (
          <Button variant="primary" size="lg" icon={<ArrowRight className="size-5" aria-hidden />} onClick={() => navigate(ROUTES.exterior)}>
            Continuar a carrosseria
          </Button>
        )
      }
    >
      <div className="mx-auto grid w-full max-w-5xl gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
        <div className="flex flex-col gap-3">
          <div className="h-[300px] rounded-2xl border border-line bg-bg-2 p-3 sm:h-[380px] lg:h-[520px]">
            <VehicleViewer
              wheels={wheels}
              selectedWheel={selected}
              onSelectWheel={selectWheel}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onToggleViewMode={toggleViewMode}
            />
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
            {next ? (
              <>
                <p className="font-display text-2xl font-semibold">{WHEEL_POSITIONS[next].label}</p>
                <p className="text-sm text-fg-2">Flanc i banda de rodament</p>
              </>
            ) : (
              <>
                <p className="font-display text-2xl font-semibold">Carrosseria 360°</p>
                <p className="text-sm text-fg-2">Les quatre rodes estan capturades</p>
              </>
            )}
          </Card>

          <ul className="flex flex-col gap-2" aria-label="Ordre de captura">
            {CAPTURE_ORDER.map((id) => {
              const error = errorMessage(views[id].error)
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => selectWheel(id)}
                    className={`flex min-h-14 w-full items-center gap-3 rounded-xl border bg-surface px-3 text-left hover:bg-surface-2 ${
                      selected === id ? 'border-rodi' : error ? 'border-crit' : 'border-line'
                    }`}
                  >
                    <span className="w-7 font-mono text-sm font-bold">{id}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{WHEEL_POSITIONS[id].label}</span>
                      {error && <span className="block truncate text-xs text-crit">Error d'anàlisi</span>}
                    </span>
                    <StatusBadge status={wheels[id]} size="sm" />
                    <ChevronRight className="size-4 text-muted" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </div>

      <TireDetailPanel
        open={selected !== null}
        onClose={closePanel}
        wheel={selected}
        status={selected ? wheels[selected] : 'pendent'}
        zones={
          selected
            ? treadZonesVisual(views[selected].tire.tread, views[selected].treadBusy)
            : treadZonesVisual(views.DE.tire.tread, false)
        }
        sidewall={sidewallFieldsVisual(selected ? views[selected].tire.sidewall : views.DE.tire.sidewall)}
        actions={
          <div className="flex gap-2 [&>*]:flex-1">
            <Button
              variant="secondary"
              icon={<Pencil className="size-4" aria-hidden />}
              onClick={() => {
                if (!selected) return
                closePanel()
                setCorrecting(selected)
              }}
            >
              Introduir a mà
            </Button>
            <Button variant="primary" icon={<Camera className="size-4" aria-hidden />} onClick={() => selected && goCapture(selected)}>
              Capturar aquesta roda
            </Button>
          </div>
        }
      />
      <CorrectionSheet wheel={correcting} onClose={() => setCorrecting(null)} />
    </AppShell>
  )
}
