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
      <div className="mx-auto grid w-full max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-3">
          <div className="stage h-[340px] rounded-[var(--radius-stage)] p-1.5 sm:h-[420px] lg:h-[560px]">
            <VehicleViewer
              wheels={wheels}
              selectedWheel={selected}
              onSelectWheel={selectWheel}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onToggleViewMode={toggleViewMode}
            />
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {/* Una sola cosa principal: la roda que toca i el progrés de la captura */}
          <Card highlight>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="label-caps">{next ? 'Següent roda' : 'Pneumàtics fets'}</p>
                <p className="mt-2 font-display text-[30px] leading-8 font-semibold">
                  {next ? WHEEL_POSITIONS[next].label : 'Carrosseria 360°'}
                </p>
                <p className="mt-1 text-sm text-fg-2">
                  {next ? 'Flanc i banda de rodament' : 'Les quatre rodes estan capturades'}
                </p>
              </div>
              <p className="shrink-0 text-right" aria-label={`${done} de 4 rodes capturades`}>
                <span className={`num-xl ${done > 0 ? 'text-fg' : 'text-muted'}`}>{done}</span>
                <span className="num text-lg text-muted">/4</span>
              </p>
            </div>
            <div className="mt-4 grid grid-cols-4 gap-1" aria-hidden>
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`h-[3px] rounded-full transition-colors duration-300 ${i < done ? 'bg-fg-2' : 'bg-line-2'}`}
                />
              ))}
            </div>
          </Card>

          <p className="label-caps mt-2">Ordre de captura</p>
          <ul className="panel flex flex-col overflow-hidden rounded-[var(--radius-card)]" aria-label="Ordre de captura">
            {CAPTURE_ORDER.map((id) => {
              const error = errorMessage(views[id].error)
              return (
                <li key={id} className="border-line not-first:border-t">
                  <button
                    type="button"
                    onClick={() => selectWheel(id)}
                    aria-pressed={selected === id}
                    className={`relative flex min-h-14 w-full items-center gap-3 px-4 text-left transition-colors duration-200 hover:bg-surface-2 ${
                      selected === id ? 'bg-surface-2' : ''
                    }`}
                  >
                    {/* Selecció: filet groc a l'esquerra; error: filet vermell */}
                    {(selected === id || error) && (
                      <span aria-hidden className={`absolute inset-y-2 left-0 w-[2px] rounded-full ${selected === id ? 'bg-rodi' : 'bg-crit'}`} />
                    )}
                    <span
                      className={`grid h-7 w-9 shrink-0 place-items-center rounded-md border font-mono text-xs font-bold ${
                        selected === id ? 'border-rodi/50 bg-rodi-dim text-rodi' : 'border-line-2 bg-bg-2 text-fg'
                      }`}
                    >
                      {id}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{WHEEL_POSITIONS[id].label}</span>
                      {error && <span className="block truncate text-xs text-crit">Error d'anàlisi</span>}
                    </span>
                    <StatusBadge status={wheels[id]} size="sm" />
                    <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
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
              Capturar
            </Button>
          </div>
        }
      />
      <CorrectionSheet wheel={correcting} onClose={() => setCorrecting(null)} />
    </AppShell>
  )
}
