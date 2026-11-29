import { ArrowRight, Camera, Pencil } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { ScenePanel } from '../components/ui/ScenePanel'
import { VehicleViewer } from '../components/vehicle/VehicleViewer'
import { TireDetailPanel } from '../components/results/TireDetailPanel'
import { WheelGrid, statusSummary, wheelGridItems } from '../components/results/WheelGrid'
import { CorrectionSheet } from '../components/forms/CorrectionSheet'
import { WHEEL_IDS, WHEEL_POSITIONS, type WheelId } from '../lib/wheel-positions'
import { CAPTURE_ORDER } from '../components/vehicle/capture-order'
import { useClosePanelOnLeave } from '../hooks/useClosePanelOnLeave'
import { nextUncapturedWheel, sidewallFieldsVisual, treadZonesVisual, useWheelViews, wheelStatuses } from '../store/selectors'
import { useUiStore } from '../store/ui.store'
import { useTheme } from '../hooks/useTheme'

/** 3 · Pneumàtics. El cotxe protagonista amb les quatre rodes i el seu estat; la roda següent, a l'acció. */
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
          <Button
            variant="primary"
            size="lg"
            icon={<Camera className="size-5" aria-hidden />}
            onClick={() => goCapture(next)}
            aria-label={`Fotografiar roda ${WHEEL_POSITIONS[next].label.toLowerCase()}`}
          >
            {/* Nom complet quan hi cap; al mòbil, forma curta amb el codi (no es talla mai) */}
            <span className="hidden whitespace-nowrap sm:inline">{`Fotografiar roda ${WHEEL_POSITIONS[next].label.toLowerCase()}`}</span>
            <span className="whitespace-nowrap sm:hidden">{`Fotografiar · ${next}`}</span>
          </Button>
        ) : (
          <Button variant="primary" size="lg" icon={<ArrowRight className="size-5" aria-hidden />} onClick={() => navigate(ROUTES.exterior)}>
            Passar a la carrosseria
          </Button>
        )
      }
    >
      {/* Escena principal: el cotxe ocupa tota la pantalla i el panell hi sura a sobre */}
      <div className="scene-bg absolute inset-0" />
      <div className="absolute inset-x-0 top-0 bottom-[232px] lg:right-[420px] lg:bottom-0 xl:right-[440px]">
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
        label="Rodes"
        summary={
          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-4">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold">{statusSummary(wheels)}</p>
                <p className="truncate text-xs text-muted">
                  {next ? `Següent: roda ${WHEEL_POSITIONS[next].label.toLowerCase()}` : 'Les quatre rodes estan capturades'}
                </p>
              </div>
              <p className="num shrink-0 text-sm text-muted" aria-label={`${done} de 4 rodes capturades`}>
                <span className={done > 0 ? 'text-fg' : ''}>{done}</span>/4
              </p>
            </div>
            <WheelGrid items={wheelGridItems(views, wheels)} selected={selected} next={next} onSelect={selectWheel} />
          </div>
        }
      />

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
              Corregir a mà
            </Button>
            <Button variant="primary" icon={<Camera className="size-5" aria-hidden />} onClick={() => selected && goCapture(selected)}>
              Fotografiar
            </Button>
          </div>
        }
      />
      <CorrectionSheet wheel={correcting} onClose={() => setCorrecting(null)} />
    </AppShell>
  )
}
