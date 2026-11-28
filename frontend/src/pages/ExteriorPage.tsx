import { ArrowRight, Check, Circle, Plus, RotateCcw, Square, Trash2, Upload } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { StatusBadge } from '../components/ui/StatusBadge'
import { VehicleViewer } from '../components/vehicle/VehicleViewer'
import { DamageDetailPanel } from '../components/results/DamageDetailPanel'
import { useClosePanelOnLeave } from '../hooks/useClosePanelOnLeave'
import { useVideoCapture } from '../hooks/useVideoCapture'
import { useAnalysisQueue } from '../store/analysis-queue.store'
import { useInspectionStore } from '../store/inspection.store'
import { errorMessage, useDamagesView, useWheelViews, wheelStatuses } from '../store/selectors'
import { useUiStore } from '../store/ui.store'

const formatClock = (ms: number) => {
  const seconds = Math.floor(ms / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

/**
 * 5 · Carrosseria 360°. Guia circular i marcadors de danys.
 * El vídeo (gravat a l'app, amb la càmera nativa o de la galeria) s'envia a la cua en tenir-lo,
 * i el recepcionista pot passar a la revisió sense esperar.
 */
export function ExteriorPage() {
  const navigate = useNavigate()
  useClosePanelOnLeave()

  const video = useVideoCapture()
  const damages = useDamagesView()
  const wheels = wheelStatuses(useWheelViews())
  const retry = useAnalysisQueue((state) => state.retry)
  const setDamageReview = useInspectionStore((state) => state.setDamageReview)
  const { selectedDamageId, openPanel, viewMode, selectDamage, closePanel, setViewMode, toggleViewMode } = useUiStore()
  const selected = openPanel === 'damage' ? selectedDamageId : null
  const current = damages.items.find((item) => item.damage.id === selected) ?? null

  // Cada vídeo nou s'envia a analitzar en cuant està disponible.
  const { file, submit } = video
  useEffect(() => {
    if (file) submit()
  }, [file, submit])

  const job = damages.job
  const error = job?.status === 'error' ? errorMessage(job.error) : null

  const primary = video.recording ? (
    <Button variant="primary" size="lg" icon={<Square className="size-4 fill-current" aria-hidden />} onClick={video.stopRecording}>
      Aturar · {formatClock(video.elapsedMs)}
    </Button>
  ) : (
    <Button
      variant="primary"
      size="lg"
      icon={<Circle className="size-4 fill-current" aria-hidden />}
      onClick={() => (video.canRecordInApp ? void video.startRecording() : video.openNativeRecorder())}
    >
      {damages.analyzed || job ? 'Repetir volta' : 'Gravar volta'}
    </Button>
  )

  const review = (id: string, status: 'confirmed' | 'discarded') => {
    setDamageReview(id, status)
    closePanel()
  }

  return (
    <AppShell
      route="exterior"
      primary={primary}
      secondary={
        <>
          <Button
            variant="secondary"
            icon={<Upload className="size-4" aria-hidden />}
            onClick={video.openGallery}
            disabled={video.recording}
          >
            Carregar vídeo
          </Button>
          <Button variant="ghost" icon={<ArrowRight className="size-4" aria-hidden />} onClick={() => navigate(ROUTES.review)}>
            Revisió
          </Button>
        </>
      }
    >
      <input {...video.nativeInputProps} />
      <input {...video.galleryInputProps} />

      <div className="mx-auto grid w-full max-w-5xl gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
        <div className="flex flex-col gap-3">
          <div className="relative h-[320px] overflow-hidden rounded-2xl border border-line bg-bg-2 p-3 sm:h-[400px] lg:h-[520px]">
            {video.recording ? (
              <video
                ref={video.liveVideoRef}
                autoPlay
                muted
                playsInline
                aria-label="Vista de la càmera durant la gravació"
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <VehicleViewer
                wheels={wheels}
                damages={damages.markers}
                selectedDamage={selected}
                onSelectDamage={selectDamage}
                showOrbit
                showLabels={false}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                onToggleViewMode={toggleViewMode}
              />
            )}
            <span className="absolute top-3 left-3 rounded-md bg-surface/80 px-2 py-1 font-mono text-sm">
              {formatClock(video.elapsedMs)}
            </span>
          </div>
          {video.error && (
            <p role="alert" className="text-sm text-crit">
              {video.error}
            </p>
          )}
          <Card heading="Com fer la volta">
            <ol className="list-inside list-decimal space-y-1 text-sm text-fg-2">
              <li>Comença al davant dret, on has acabat l'última roda.</li>
              <li>Camina a poc a poc al voltant del vehicle.</li>
              <li>Mantén tot el cotxe dins de la pantalla.</li>
            </ol>
            <p className="mt-2 text-xs text-muted">Distància i durada: pendent del protocol de l'equip de visió.</p>
          </Card>
        </div>

        <div className="flex flex-col gap-2">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Anàlisi de danys</p>
              <StatusBadge
                size="sm"
                {...(damages.busy
                  ? { status: 'processant', label: 'Analitzant' }
                  : error
                    ? { status: 'critic', label: 'Error' }
                    : damages.analyzed
                      ? { status: 'correcte', label: `${damages.items.length} detectats` }
                      : { status: 'pendent', label: 'Sense vídeo' })}
              />
            </div>
            {error && (
              <div className="mt-2 flex flex-col gap-2">
                <p role="alert" className="text-xs text-crit">
                  {error}
                </p>
                <Button variant="secondary" icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => retry('damages')}>
                  Tornar a provar
                </Button>
              </div>
            )}
            {damages.items[0]?.origin === 'IA · simulat' && (
              <p className="mt-1 text-xs text-muted">Resultat simulat: encara no prové de l'algoritme real.</p>
            )}
          </Card>

          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">Danys</p>
            {/* Afegir un dany a mà necessita un formulari i una taxonomia de zones (Q-09): pendent. */}
            <Button variant="ghost" icon={<Plus className="size-4" aria-hidden />} className="min-h-9 px-2" pending>
              Afegir dany
            </Button>
          </div>
          <ul className="flex flex-col gap-2">
            {damages.items.map((item) => (
              <li key={item.damage.id}>
                <button
                  type="button"
                  onClick={() => selectDamage(item.damage.id)}
                  className={`flex min-h-14 w-full items-center gap-3 rounded-xl border bg-surface px-3 text-left hover:bg-surface-2 ${
                    selected === item.damage.id ? 'border-rodi' : 'border-line'
                  }`}
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-fg text-sm font-bold text-bg">
                    {item.number}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{item.zoneLabel}</span>
                    <span className="block truncate text-xs text-muted">
                      {item.typeLabel} · {item.severityLabel}
                      {item.review === 'confirmed' && ' · Confirmat'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <DamageDetailPanel
        open={current !== null}
        onClose={closePanel}
        number={current?.number ?? null}
        zone={current?.zoneLabel}
        category={current ? `${current.typeLabel} · ${current.severityLabel}` : undefined}
        origin={current?.origin}
        actions={
          current && (
            <div className="flex gap-2 [&>*]:flex-1">
              <Button variant="secondary" icon={<Trash2 className="size-4" aria-hidden />} onClick={() => review(current.damage.id, 'discarded')}>
                Descartar
              </Button>
              <Button variant="primary" icon={<Check className="size-4" aria-hidden />} onClick={() => review(current.damage.id, 'confirmed')}>
                Confirmar
              </Button>
            </div>
          )
        }
      />
    </AppShell>
  )
}
