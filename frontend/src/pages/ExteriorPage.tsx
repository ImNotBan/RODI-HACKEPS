import { ArrowRight, Check, ChevronRight, Circle, RotateCcw, Square, Trash2, Upload, Video } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { ScenePanel } from '../components/ui/ScenePanel'
import { StatusBadge } from '../components/ui/StatusBadge'
import { StateMessage } from '../components/ui/StateMessage'
import { VehicleViewer } from '../components/vehicle/VehicleViewer'
import { DamageDetailPanel } from '../components/results/DamageDetailPanel'
import { useClosePanelOnLeave } from '../hooks/useClosePanelOnLeave'
import { useVideoCapture } from '../hooks/useVideoCapture'
import { useAnalysisQueue } from '../store/analysis-queue.store'
import { useInspectionStore } from '../store/inspection.store'
import { damageEvidenceUrl, errorMessage, useDamagesView, useWheelViews, wheelStatuses } from '../store/selectors'
import { useUiStore } from '../store/ui.store'
import { useTheme } from '../hooks/useTheme'

const HOW_TO = [
  "Comença al davant dret, on has acabat l'última roda.",
  'Camina a poc a poc al voltant del vehicle.',
  'Mantén tot el cotxe dins de la pantalla.',
]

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
  const { theme } = useTheme()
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

  // Amb el vídeo ja enviat, el pas següent és la revisió: passa a ser l'acció principal.
  const hasVideo = damages.analyzed || Boolean(job)
  const record = () => (video.canRecordInApp ? void video.startRecording() : video.openNativeRecorder())
  const recordIcon = <Circle className="size-4 fill-current" aria-hidden />

  let primary
  if (video.recording) {
    primary = (
      <Button variant="primary" size="lg" icon={<Square className="size-4 fill-current" aria-hidden />} onClick={video.stopRecording}>
        Aturar gravació · {formatClock(video.elapsedMs)}
      </Button>
    )
  } else if (hasVideo) {
    primary = (
      <Button variant="primary" size="lg" icon={<ArrowRight className="size-5" aria-hidden />} onClick={() => navigate(ROUTES.review)}>
        Continuar a la revisió
      </Button>
    )
  } else {
    primary = (
      <Button variant="primary" size="lg" icon={recordIcon} onClick={record}>
        Gravar volta
      </Button>
    )
  }

  const review = (id: string, status: 'confirmed' | 'discarded') => {
    setDamageReview(id, status)
    closePanel()
  }

  let damageList
  if (damages.busy && damages.items.length === 0) {
    // Càrrega: esquelet amb la forma de la llista
    damageList = (
      <ul className="flex flex-col gap-2" aria-hidden>
        {[0, 1].map((i) => (
          <li key={i} className="panel flex min-h-14 items-center gap-3 rounded-[var(--radius-card)] px-3">
            <span className="skeleton size-7 shrink-0 !rounded-full" />
            <span className="flex flex-1 flex-col gap-1.5">
              <span className="skeleton h-3 w-2/3" />
              <span className="skeleton h-2.5 w-1/3" />
            </span>
          </li>
        ))}
      </ul>
    )
  } else if (damages.items.length === 0) {
    if (damages.analyzed) {
      damageList = (
        <StateMessage tone="empty" icon={Check} title="Cap dany detectat">
          L'anàlisi de la volta no ha trobat danys a la carrosseria.
        </StateMessage>
      )
    } else if (!error) {
      damageList = (
        <StateMessage tone="empty" icon={Video} title="Encara no hi ha vídeo">
          Grava la volta o carrega un vídeo per veure els danys aquí.
        </StateMessage>
      )
    }
  } else {
    damageList = (
      <ul className="panel flex flex-col overflow-hidden rounded-[var(--radius-card)]">
        {damages.items.map((item) => (
          <li key={item.damage.id} className="border-line not-first:border-t">
            <button
              type="button"
              onClick={() => selectDamage(item.damage.id)}
              aria-pressed={selected === item.damage.id}
              className={`relative flex min-h-14 w-full items-center gap-3 px-4 text-left transition-colors duration-200 hover:bg-surface-2 ${
                selected === item.damage.id ? 'bg-surface-2' : ''
              }`}
            >
              {selected === item.damage.id && <span aria-hidden className="absolute inset-y-2 left-0 w-[2px] rounded-full bg-rodi" />}
              <span className="num grid size-7 shrink-0 place-items-center rounded-full bg-fg text-sm font-bold text-bg">
                {item.number}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{item.zoneLabel}</span>
                <span className="block truncate text-xs text-muted">
                  {item.typeLabel} · {item.severityLabel}
                  {item.review === 'confirmed' && ' · Confirmat'}
                  {/* Sense marcador al cotxe: l'anàlisi no ha dit el costat (p. ex. «Front wheel»). */}
                  {!item.marker && ' · Costat no indicat'}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <AppShell
      route="exterior"
      immersive
      skippable={!hasVideo && !video.recording}
      skipLabel="Ometre la volta"
      primary={primary}
      secondary={
        <>
          {hasVideo && !video.recording && (
            <Button variant="link" icon={recordIcon} onClick={record} className="whitespace-nowrap">
              Repetir volta
            </Button>
          )}
          <Button
            variant="link"
            icon={<Upload className="size-4" aria-hidden />}
            onClick={video.openGallery}
            disabled={video.recording}
            className="whitespace-nowrap"
          >
            Carregar vídeo
          </Button>
        </>
      }
    >
      <input {...video.nativeInputProps} />
      <input {...video.galleryInputProps} />

      {/* Escena principal: el cotxe amb la guia de la volta; mentre es grava, la càmera */}
      <div className="scene-bg absolute inset-0" />
      <div className="absolute inset-x-0 top-0 bottom-[38%] lg:right-[420px] lg:bottom-0 xl:right-[440px]">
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
          key={theme} // en canviar de tema, el 3D torna a llegir els colors (styles/theme-light.css)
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
        <span
          className={`glass-panel absolute top-3 left-4 z-10 inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-mono text-xs ${
            video.recording ? '!border-crit/50 text-fg' : 'text-fg-2'
          }`}
        >
          <span aria-hidden className={`size-1.5 rounded-full ${video.recording ? 'animate-soft-pulse bg-crit' : 'bg-muted'}`} />
          {video.recording && <span className="sr-only">Gravant</span>}
          {formatClock(video.elapsedMs)}
        </span>
      </div>

      <ScenePanel
        label="Danys de la carrosseria"
        summary={
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="label-caps">Anàlisi de danys</p>
              <StatusBadge
                size="sm"
                {...(damages.busy
                  ? { status: 'processant', label: 'Analitzant' }
                  : error
                    ? { status: 'critic', label: 'Error' }
                    : damages.analyzed
                      ? { status: 'pendent', label: 'Analitzat' }
                      : { status: 'pendent', label: 'Sense vídeo' })}
              />
            </div>
            {error ? (
              <StateMessage
                tone="error"
                title="L'anàlisi no s'ha completat"
                className="mt-3"
                action={
                  <Button variant="secondary" icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => retry('damages')}>
                    Tornar a provar
                  </Button>
                }
              >
                {error}
              </StateMessage>
            ) : (
              <p className="mt-2 text-xs leading-[18px] text-muted">
                {damages.busy
                  ? 'Analitzant el vídeo. Pots passar a la revisió sense esperar.'
                  : "El vídeo s'analitza en segon pla en acabar la volta."}
              </p>
            )}
            {damages.items[0]?.origin === 'IA · simulat' && (
              <p className="mt-1 text-xs text-muted">Resultat simulat: encara no prové de l'algoritme real.</p>
            )}
            <p className="mt-3 leading-none" aria-label={`${damages.analyzed ? damages.items.length : 0} danys detectats`}>
              <span className={`num text-[48px] font-medium tracking-[-0.04em] ${damages.analyzed ? 'text-fg' : 'text-muted'}`}>
                {damages.analyzed ? damages.items.length : '—'}
              </span>
              <span className="ml-2 text-sm text-muted">danys detectats</span>
            </p>
            {damages.analyzed && damages.markers.length < damages.items.length && (
              <p className="mt-2 text-xs leading-[18px] text-muted">
                {damages.markers.length} {damages.markers.length === 1 ? 'situat' : 'situats'} al cotxe ·{' '}
                {damages.items.length - damages.markers.length} només a la llista: l'anàlisi no n'ha indicat el costat.
              </p>
            )}
          </div>
        }
      >
        {video.error && (
          <StateMessage tone="error" title="No s'ha pogut gravar">
            {video.error}
          </StateMessage>
        )}
        <div className="flex flex-col gap-3">
          {/* «Afegir dany» a mà tornarà amb la taxonomia de zones (Q-09); ara no es mostra un botó inactiu. */}
          <p className="label-caps -mb-1">Danys</p>
          {damageList}
        </div>
          <div>
            <p className="label-caps mb-2">Com fer la volta</p>
            <ol className="flex flex-col gap-2 text-sm text-fg-2">
              {HOW_TO.map((step, i) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="num mt-px w-5 shrink-0 text-xs text-muted">{String(i + 1).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1">{step}</span>
                </li>
              ))}
            </ol>
            <p className="mt-3 border-t border-line pt-2.5 text-xs text-muted">
              Distància i durada: pendent del protocol de l'equip de visió.
            </p>
          </div>
      </ScenePanel>

      <DamageDetailPanel
        open={current !== null}
        onClose={closePanel}
        number={current?.number ?? null}
        zone={current?.zoneLabel}
        category={current ? `${current.typeLabel} · ${current.severityLabel}` : undefined}
        origin={current?.origin}
        evidenceUrl={current ? damageEvidenceUrl(current.damage) : undefined}
        evidenceTimestampSeconds={current?.damage.evidence?.timestamp_seconds}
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
