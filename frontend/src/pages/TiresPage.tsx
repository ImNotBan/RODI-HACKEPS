import { ArrowRight, Camera, ChevronRight, Pencil } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { ScenePanel } from '../components/ui/ScenePanel'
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
import { useTheme } from '../hooks/useTheme'

/** 3 · Pneumàtics. Visor amb les quatre rodes i la roda següent. */
export function TiresPage() {
  const { theme } = useTheme()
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
      immersive
      skippable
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
      {/* Escena principal: el cotxe ocupa tota la pantalla */}
      <div className="scene-bg absolute inset-0" />
      <div className="absolute inset-x-0 top-0 bottom-[34%] lg:right-[420px] lg:bottom-0 xl:right-[440px]">
        <VehicleViewer
          key={theme} // en canviar de tema, el 3D torna a llegir els colors (styles/theme-light.css)
          wheels={wheels}
          selectedWheel={selected}
          onSelectWheel={selectWheel}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onToggleViewMode={toggleViewMode}
        />
      </div>

      <ScenePanel
        label="Captura dels pneumàtics"
        summary={
          <div>
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="label-caps">{next ? 'Següent roda' : 'Pneumàtics fets'}</p>
                <p className="mt-1.5 truncate font-display text-[28px] leading-8 font-semibold">
                  {next ? WHEEL_POSITIONS[next].label : 'Carrosseria 360°'}
                </p>
              </div>
              <p className="shrink-0 leading-none" aria-label={`${done} de 4 rodes capturades`}>
                <span className={`num text-[48px] font-medium tracking-[-0.04em] ${done > 0 ? 'text-fg' : 'text-muted'}`}>{done}</span>
                <span className="num ml-0.5 text-base text-muted">/4</span>
              </p>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1" aria-hidden>
              {CAPTURE_ORDER.map((id) => (
                <span
                  key={id}
                  className={`h-[3px] rounded-full transition-colors duration-300 ${views[id].captured ? 'bg-fg-2' : 'bg-line-2'}`}
                />
              ))}
            </div>
            <p className="mt-2.5 text-xs text-muted">
              {next ? 'Flanc i banda de rodament. Toca una roda per veure-la.' : 'Les quatre rodes estan capturades.'}
            </p>
          </div>
        }
      >
        <div>
          <p className="label-caps mb-2">Ordre de captura</p>
          <ul className="flex flex-col" aria-label="Ordre de captura">
            {CAPTURE_ORDER.map((id) => {
              const error = errorMessage(views[id].error)
              return (
                <li key={id} className="border-line/70 not-first:border-t">
                  <button
                    type="button"
                    onClick={() => selectWheel(id)}
                    aria-pressed={selected === id}
                    className="group relative flex min-h-14 w-full items-center gap-3 rounded-lg px-1 text-left transition-colors duration-200 hover:bg-white/[0.03]"
                  >
                    <span
                      className={`grid h-7 w-9 shrink-0 place-items-center rounded-md border font-mono text-xs font-bold transition-colors duration-200 ${
                        selected === id ? 'border-rodi bg-rodi text-rodi-ink' : 'border-line-2 text-fg'
                      }`}
                    >
                      {id}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{WHEEL_POSITIONS[id].label}</span>
                      {error && <span className="block truncate text-xs text-crit">Error d'anàlisi</span>}
                    </span>
                    <StatusBadge status={wheels[id]} size="sm" />
                    <ChevronRight className="size-4 shrink-0 text-muted transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </ScenePanel>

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
