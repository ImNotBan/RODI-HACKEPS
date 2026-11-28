import { ArrowRight, Camera, ImageUp, Pencil, Plus, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { StatusBadge } from '../components/ui/StatusBadge'
import type { VisualStatus } from '../components/ui/status'
import { CaptureGuide, type CaptureMode } from '../components/capture/CaptureGuide'
import { ScanOverlay } from '../components/capture/ScanOverlay'
import { StateMessage } from '../components/ui/StateMessage'
import { TreadZones } from '../components/results/TreadZones'
import { CorrectionSheet } from '../components/forms/CorrectionSheet'
import { WHEEL_IDS, WHEEL_POSITIONS, type WheelId } from '../lib/wheel-positions'
import { CAPTURE_ORDER } from '../components/vehicle/capture-order'
import { usePhotoCapture } from '../hooks/usePhotoCapture'
import { TREAD_MAX_IMAGES } from '../services/inspection.service'
import { useAnalysisQueue, type AnalysisJob } from '../store/analysis-queue.store'
import {
  errorMessage,
  nextUncapturedWheel,
  sidewallFieldsVisual,
  treadZonesVisual,
  useWheelViews,
  type WheelView,
} from '../store/selectors'

const TABS: { id: CaptureMode; label: string }[] = [
  { id: 'flanc', label: 'Flanc' },
  { id: 'dibuix', label: 'Dibuix' },
]

/**
 * 4 · Escaneig i anàlisi, amb pestanyes Flanc / Dibuix.
 *
 * Cada foto s'envia a la cua d'anàlisi en fer-la; el recepcionista pot passar a la roda
 * següent sense esperar el resultat. Les fotos del dibuix (1–3) es tornen a enviar juntes
 * cada vegada que se n'afegeix una (l'API les analitza en una sola crida).
 */
export function CapturePage() {
  const [params] = useSearchParams()
  const requested = params.get('roda')
  const wheel: WheelId = WHEEL_IDS.find((id) => id === requested) ?? CAPTURE_ORDER[0]
  // key: cada roda comença amb l'estat local net (pestanya i fotos).
  return <WheelCapture key={wheel} wheel={wheel} />
}

/** Estat de l'anàlisi per a la targeta i el text que l'acompanya. */
function analysisBadge(
  job: AnalysisJob | undefined,
  hasData: boolean,
  dataStatus: VisualStatus,
  dataLabel?: string,
): { status: VisualStatus; label?: string } {
  if (job?.status === 'pending' || job?.status === 'processing') return { status: 'processant', label: 'Analitzant' }
  if (job?.status === 'error' && !hasData) return { status: 'critic', label: 'Error' }
  if (hasData) return { status: dataStatus, label: dataLabel }
  return { status: 'pendent', label: 'Sense foto' }
}

function WheelCapture({ wheel }: { wheel: WheelId }) {
  const navigate = useNavigate()
  const views = useWheelViews()
  const view: WheelView = views[wheel]
  const { enqueueSidewall, enqueueTread, retry } = useAnalysisQueue()

  const [tab, setTab] = useState<CaptureMode>(() => (view.sidewallCaptured && !view.treadCaptured ? 'dibuix' : 'flanc'))
  const [treadFiles, setTreadFiles] = useState<File[]>([])
  const [correcting, setCorrecting] = useState(false)

  const sidewallPhoto = usePhotoCapture({
    onSelect: (file) => {
      enqueueSidewall(wheel, file)
      setTab('dibuix')
    },
  })
  const treadPhoto = usePhotoCapture({
    onSelect: (file) => {
      const files = [...treadFiles, file].slice(0, TREAD_MAX_IMAGES)
      setTreadFiles(files)
      enqueueTread(wheel, files)
    },
  })
  const photo = tab === 'flanc' ? sidewallPhoto : treadPhoto

  const next = nextUncapturedWheel(views, CAPTURE_ORDER, wheel)
  const goNext = () => navigate(next ? `${ROUTES.capture}?roda=${next}` : ROUTES.tires)
  const nextLabel = next ? `Següent: ${WHEEL_POSITIONS[next].label.toLowerCase()}` : 'Tornar a pneumàtics'

  const job = tab === 'flanc' ? view.sidewallJob : view.treadJob
  const hasData = tab === 'flanc' ? view.tire.sidewall.source !== 'missing' : view.tire.tread.status !== null
  const sidewallLabel = view.tire.sidewall.source === 'manual' ? 'Introduït a mà' : 'Llegit'
  const badge =
    tab === 'flanc'
      ? analysisBadge(job, hasData, 'correcte', sidewallLabel)
      : analysisBadge(job, hasData, view.status)
  const error = job?.status === 'error' ? errorMessage(job.error) : null
  const analysing = job?.status === 'pending' || job?.status === 'processing'

  const treadCount = treadFiles.length
  const canAddTread = treadCount < TREAD_MAX_IMAGES

  let primary
  if (tab === 'flanc') {
    primary = (
      <Button variant="primary" size="lg" icon={<Camera className="size-5" aria-hidden />} onClick={sidewallPhoto.openCamera}>
        {view.sidewallCaptured ? 'Repetir flanc' : 'Capturar flanc'}
      </Button>
    )
  } else if (treadCount === 0 && !view.treadCaptured) {
    primary = (
      <Button variant="primary" size="lg" icon={<Camera className="size-5" aria-hidden />} onClick={treadPhoto.openCamera}>
        Capturar dibuix
      </Button>
    )
  } else {
    primary = (
      <Button variant="primary" size="lg" icon={<ArrowRight className="size-5" aria-hidden />} onClick={goNext}>
        {nextLabel}
      </Button>
    )
  }

  return (
    <AppShell
      route="capture"
      title={`${wheel} · ${WHEEL_POSITIONS[wheel].label}`}
      primary={primary}
      secondary={
        <>
          {tab === 'dibuix' && (treadCount > 0 || view.treadCaptured) && (
            <Button
              variant="secondary"
              icon={<Plus className="size-4" aria-hidden />}
              onClick={treadPhoto.openCamera}
              disabled={!canAddTread}
              className="whitespace-nowrap"
            >
              {treadCount === 0 ? 'Repetir' : `Afegir ${treadCount}/${TREAD_MAX_IMAGES}`}
            </Button>
          )}
          <Button
            variant="secondary"
            icon={<ImageUp className="size-4" aria-hidden />}
            onClick={photo.openGallery}
            disabled={tab === 'dibuix' && !canAddTread}
          >
            Galeria
          </Button>
          <Button variant="ghost" icon={<Pencil className="size-4" aria-hidden />} onClick={() => setCorrecting(true)} className="whitespace-nowrap" aria-label="Introduir a mà">
            A mà
          </Button>
        </>
      }
    >
      {/* Inputs natius ocults: càmera posterior i galeria */}
      <input {...sidewallPhoto.cameraInputProps} />
      <input {...sidewallPhoto.galleryInputProps} />
      <input {...treadPhoto.cameraInputProps} />
      <input {...treadPhoto.galleryInputProps} />

      <div className="mx-auto grid w-full max-w-5xl gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <div className="flex flex-col gap-3">
          <div
            role="tablist"
            aria-label="Tipus de foto"
            className="grid grid-cols-2 gap-1 rounded-[14px] border border-line bg-bg-2 p-1 shadow-[inset_0_1px_2px_rgb(0_0_0/0.4)]"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`min-h-11 rounded-[10px] text-sm font-semibold transition-[background-color,color,box-shadow] duration-200 ease-out ${
                  tab === t.id
                    ? 'bg-gradient-to-b from-surface-3 to-surface-2 text-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_1px_3px_rgb(0_0_0/0.5)]'
                    : 'text-muted hover:text-fg-2'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <ScanOverlay active={analysing} className="rounded-2xl border border-line shadow-[0_18px_40px_-24px_rgb(0_0_0/0.9)]">
            <CaptureGuide mode={tab} className="max-h-[52dvh] lg:max-h-none">
              {photo.previewUrl && (
                <img src={photo.previewUrl} alt={`Última foto del ${tab === 'flanc' ? 'flanc' : 'dibuix'}`} className="h-full w-full object-cover" />
              )}
            </CaptureGuide>
          </ScanOverlay>
          {photo.error && (
            <StateMessage tone="error" title="No s'ha pogut obrir la foto">
              {photo.error}
            </StateMessage>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="label-caps">Anàlisi · {tab === 'flanc' ? 'flanc' : 'dibuix'}</p>
              <StatusBadge status={badge.status} label={badge.label} size="sm" />
            </div>
            {error ? (
              <StateMessage
                tone="error"
                title="L'anàlisi no s'ha completat"
                className="mt-3"
                action={
                  <Button
                    variant="secondary"
                    icon={<RotateCcw className="size-4" aria-hidden />}
                    onClick={() => job && retry(job.key)}
                  >
                    Tornar a provar
                  </Button>
                }
              >
                {error}
              </StateMessage>
            ) : (
              <p className="mt-2 text-xs leading-[18px] text-muted">
                {analysing
                  ? 'Analitzant la foto. Pots passar a la roda següent sense esperar.'
                  : "Cada foto s'analitza en segon pla mentre passes a la següent."}
              </p>
            )}
            {(tab === 'flanc' ? view.tire.sidewall.mock : view.tire.tread.mock) && (
              <p className="mt-1 text-xs text-muted">Resultat simulat: encara no prové de l'algoritme real.</p>
            )}
          </Card>

          {tab === 'dibuix' ? (
            <Card>
              <TreadZones
                zones={treadZonesVisual(view.tire.tread, view.treadBusy)}
                overall={view.tire.tread.status ? view.status : undefined}
                compact
              />
            </Card>
          ) : (
            <Card heading="Dades del flanc">
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                {sidewallFieldsVisual(view.tire.sidewall).map((f) => (
                  <div key={f.label} className="flex min-w-0 items-baseline justify-between gap-2 border-b border-line pb-1.5">
                    <dt className="truncate text-xs text-muted">{f.label}</dt>
                    <dd className={`flex items-center gap-1 font-mono text-sm ${f.value ? 'text-fg' : 'text-muted'}`}>
                      {f.value ?? '—'}
                      {f.manual && <Pencil className="size-3 text-fg-2" aria-label="Introduït a mà" />}
                    </dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}
        </div>
      </div>

      <CorrectionSheet wheel={correcting ? wheel : null} initialKind={tab} onClose={() => setCorrecting(false)} />
    </AppShell>
  )
}
