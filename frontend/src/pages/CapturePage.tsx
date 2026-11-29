import { ArrowRight, Camera, Check, ImageUp, Pencil, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { StatusBadge } from '../components/ui/StatusBadge'
import type { VisualStatus } from '../components/ui/status'
import { CaptureGuide, type CaptureMode } from '../components/capture/CaptureGuide'
import { CameraViewfinder } from '../components/capture/CameraViewfinder'
import { ScanOverlay } from '../components/capture/ScanOverlay'
import { StateMessage } from '../components/ui/StateMessage'
import { TreadZones } from '../components/results/TreadZones'
import { CorrectionSheet } from '../components/forms/CorrectionSheet'
import { WHEEL_IDS, WHEEL_POSITIONS, type WheelId } from '../lib/wheel-positions'
import { CAPTURE_ORDER } from '../components/vehicle/capture-order'
import { useObjectUrl } from '../hooks/useObjectUrl'
import { nextRubberSide, quarterTurnsToBottom, rotateImageFile, type RubberSide } from '../lib/camera-frame'
import { treadFailures, zoneFailures } from '../lib/tread-failure'
import { usePhotoCapture } from '../hooks/usePhotoCapture'
import type { SidewallCorrectionRequiredDetail } from '../services/api-types'
import {
  correctionRequiredDetail,
  TREAD_IMAGE_COUNT,
  TREAD_ZONE_ORDER,
  type TreadZoneKey,
} from '../services/inspection.service'
import { isTransientError, useAnalysisQueue, type AnalysisJob } from '../store/analysis-queue.store'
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

const ZONE_LABEL: Record<TreadZoneKey, string> = {
  inner: 'Interior',
  center: 'Centre',
  outer: 'Exterior',
}

type TreadShots = Partial<Record<TreadZoneKey, File>>

const firstMissingZone = (shots: TreadShots): TreadZoneKey | undefined =>
  TREAD_ZONE_ORDER.find((zone) => !shots[zone])

/**
 * 4 · Escaneig i anàlisi, amb pestanyes Flanc / Dibuix.
 *
 * Cada foto s'envia a la cua d'anàlisi en fer-la; el recepcionista pot passar a la roda
 * següent sense esperar el resultat.
 * El dibuix necessita tres fotos, una per zona (interior, centre i exterior), que s'envien
 * juntes i en aquest ordre quan hi són totes (docs/api.md · POST /api/analyze/tread).
 * Repetir-ne una torna a enviar les tres.
 *
 * La càmera s'obre al visor de l'app amb la guia a sobre (CameraViewfinder), perquè el text
 * del flanc o la moneda s'encaixin abans de fer la foto. Sense HTTPS, o si el visor falla,
 * el visor ho explica i ofereix la càmera nativa del mòbil.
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
  emptyLabel = 'Sense foto',
): { status: VisualStatus; label?: string } {
  if (job?.status === 'pending' || job?.status === 'processing') return { status: 'processant', label: 'Analitzant' }
  if (job?.status === 'error' && !hasData) return { status: 'critic', label: 'Error' }
  if (hasData) return { status: dataStatus, label: dataLabel }
  return { status: 'pendent', label: emptyLabel }
}

function WheelCapture({ wheel }: { wheel: WheelId }) {
  const navigate = useNavigate()
  const views = useWheelViews()
  const view: WheelView = views[wheel]
  const { enqueueSidewall, enqueueTread, retry } = useAnalysisQueue()

  const [tab, setTab] = useState<CaptureMode>(() => (view.sidewallCaptured && !view.treadCaptured ? 'dibuix' : 'flanc'))
  const [treadShots, setTreadShots] = useState<TreadShots>({})
  /** Zona on anirà la propera foto del dibuix (i la que es previsualitza). */
  const [zone, setZone] = useState<TreadZoneKey>(TREAD_ZONE_ORDER[0])
  const [correcting, setCorrecting] = useState(false)
  const [sidewallReview, setSidewallReview] = useState<SidewallCorrectionRequiredDetail | null>(null)
  const [viewfinderOpen, setViewfinderOpen] = useState(false)
  /** On queda la goma a la imatge del dibuix: depèn de com s'aguanta el mòbil. */
  const [rubberSide, setRubberSide] = useState<RubberSide>('bottom')

  const sidewallPhoto = usePhotoCapture({
    onSelect: (file) => {
      enqueueSidewall(wheel, file)
      setTab('dibuix')
    },
  })
  const treadPhoto = usePhotoCapture({
    onSelect: (file) => {
      const shots = { ...treadShots, [zone]: file }
      setTreadShots(shots)
      const missing = firstMissingZone(shots)
      if (missing) setZone(missing)
      else enqueueTread(wheel, TREAD_ZONE_ORDER.map((key) => shots[key] as File))
    },
  })
  const photo = tab === 'flanc' ? sidewallPhoto : treadPhoto
  const treadPreview = useObjectUrl(treadShots[zone])
  const previewUrl = tab === 'flanc' ? sidewallPhoto.previewUrl : treadPreview

  const next = nextUncapturedWheel(views, CAPTURE_ORDER, wheel)
  const goNext = () => navigate(next ? `${ROUTES.capture}?roda=${next}` : ROUTES.tires)
  const nextLabel = next ? `Següent: ${WHEEL_POSITIONS[next].label.toLowerCase()}` : 'Tornar a pneumàtics'

  const treadCount = TREAD_ZONE_ORDER.filter((key) => treadShots[key]).length
  const treadComplete = treadCount === TREAD_IMAGE_COUNT

  /**
   * Sempre s'obre el visor amb guia. Si el navegador no permet la càmera dins de l'app
   * (p. ex. el mòbil entra per HTTP), el visor ho explica i ofereix la càmera del mòbil,
   * en lloc d'obrir-la sense guia i sense dir per què.
   */
  const openCamera = () => setViewfinderOpen(true)

  // S'ha de cridar dins del clic: el navegador només obre l'input amb un gest de l'usuari.
  const openNativeCamera = () => {
    setViewfinderOpen(false)
    photo.openCamera()
  }

  // També es manté dins del gest de l'usuari perquè iOS i Android obrin el selector natiu.
  const openGallery = () => {
    setViewfinderOpen(false)
    photo.openGallery()
  }

  const onViewfinderCapture = async (file: File) => {
    if (tab === 'flanc') {
      setViewfinderOpen(false)
      sidewallPhoto.selectFile(file)
      return
    }
    // Dibuix: el visor continua obert per a la zona següent fins que hi són les tres.
    const remaining = firstMissingZone({ ...treadShots, [zone]: file })
    if (!remaining) setViewfinderOpen(false)
    // La foto s'envia sempre amb la goma a baix, com espera l'anàlisi.
    const upright = await rotateImageFile(file, quarterTurnsToBottom(rubberSide)).catch(() => file)
    treadPhoto.selectFile(upright)
  }
  /** Fotos del dibuix a mig fer, o cap encara i sense resultat anterior: cal capturar. */
  const treadCapturing = !treadComplete && (treadCount > 0 || !view.treadCaptured)

  const job = tab === 'flanc' ? view.sidewallJob : view.treadJob
  const treadZoneValues = Object.values(view.tire.tread.zones).filter((zone) => zone.value !== null).length
  /** Resultat parcial: alguna zona llegida però no totes (la resta, a repetir o a mà). */
  const treadPartial = view.tire.tread.status === null && treadZoneValues > 0
  const hasData =
    tab === 'flanc' ? view.tire.sidewall.source !== 'missing' : view.tire.tread.status !== null || treadPartial
  const sidewallLabel = view.tire.sidewall.source === 'manual' ? 'Introduït a mà' : 'Llegit'
  const badge =
    tab === 'flanc'
      ? analysisBadge(job, hasData, 'correcte', sidewallLabel)
      : treadPartial
        ? analysisBadge(job, true, 'pendent', `${treadZoneValues}/${TREAD_IMAGE_COUNT} zones`)
        : analysisBadge(job, hasData, view.status, undefined, treadCount > 0 ? `${treadCount}/${TREAD_IMAGE_COUNT} fotos` : undefined)
  const blockSource = tab === 'flanc' ? view.tire.sidewall.source : view.tire.tread.source
  // Un cop corregit a mà, l'error de l'anàlisi ja no bloqueja res: no cal mostrar-lo.
  const corrected = blockSource === 'manual' || blockSource === 'mixed'
  const jobError = job?.status === 'error' && !corrected ? job.error : null
  const error = errorMessage(jobError)
  const review = tab === 'flanc' ? correctionRequiredDetail(jobError) : null
  const analyzing = job?.status === 'pending' || job?.status === 'processing'
  /**
   * Zona i motiu concret de cada zona que falla en la mesura amb la moneda: de l'error, si
   * no s'ha llegit cap zona, o del resultat parcial, si n'hi ha alguna de llegida.
   */
  const failures =
    tab !== 'dibuix' || analyzing
      ? []
      : jobError
        ? treadFailures(jobError)
        : zoneFailures(view.tire.tread.failedZones)
  const failure = failures[0] ?? null
  const showProblem = Boolean(jobError) || failures.length > 0

  const openCorrection = (withReview: SidewallCorrectionRequiredDetail | null = null) => {
    setSidewallReview(withReview)
    setCorrecting(true)
  }

  let primary
  if (tab === 'flanc') {
    primary = (
      <Button variant="primary" size="lg" icon={<Camera className="size-5" aria-hidden />} onClick={openCamera}>
        {view.sidewallCaptured ? 'Repetir flanc' : 'Capturar flanc'}
      </Button>
    )
  } else if (treadCapturing) {
    primary = (
      <Button variant="primary" size="lg" icon={<Camera className="size-5" aria-hidden />} onClick={openCamera}>
        {`Capturar ${ZONE_LABEL[zone].toLowerCase()} (${treadCount + 1}/${TREAD_IMAGE_COUNT})`}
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
      skippable={!viewfinderOpen}
      primary={primary}
      secondary={
        <>
          {tab === 'dibuix' && !treadCapturing && (
            <Button
              variant="secondary"
              icon={<RotateCcw className="size-4" aria-hidden />}
              className="whitespace-nowrap"
              aria-label={treadComplete ? `Repetir la foto de la zona ${ZONE_LABEL[zone].toLowerCase()}` : 'Repetir les tres fotos del dibuix'}
              onClick={() => {
                // Sense fotos d'aquesta sessió (p. ex. després de tornar a la pantalla) cal fer-les totes.
                if (!treadComplete) setZone(TREAD_ZONE_ORDER[0])
                openCamera()
              }}
            >
              Repetir
            </Button>
          )}
          <Button variant="secondary" icon={<ImageUp className="size-4" aria-hidden />} onClick={photo.openGallery}>
            Galeria
          </Button>
          <Button
            variant="ghost"
            icon={<Pencil className="size-4" aria-hidden />}
            onClick={() => openCorrection()}
            className="whitespace-nowrap"
            aria-label="Introduir a mà"
          >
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

      <div className="mx-auto grid w-full max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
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
                className={`min-h-11 rounded-[10px] font-display text-base tracking-wide uppercase font-semibold transition-[background-color,color,box-shadow] duration-200 ease-out ${
                  tab === t.id
                    ? 'bg-gradient-to-b from-surface-3 to-surface-2 text-rodi shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_1px_3px_rgb(0_0_0/0.5)]'
                    : 'text-muted hover:text-fg-2'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'dibuix' && (
            <div role="group" aria-label="Zona del dibuix" className="grid grid-cols-3 gap-1">
              {TREAD_ZONE_ORDER.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={zone === key}
                  onClick={() => setZone(key)}
                  className={`flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border text-sm font-semibold transition-[background-color,color,border-color] duration-200 ease-out ${
                    zone === key
                      ? 'border-line-2 bg-gradient-to-b from-surface-3 to-surface-2 text-fg'
                      : 'border-line text-muted hover:text-fg-2'
                  }`}
                >
                  {treadShots[key] && <Check className="size-4" aria-label="Foto feta" />}
                  {ZONE_LABEL[key]}
                </button>
              ))}
            </div>
          )}

          <ScanOverlay
            active={analyzing}
            label={`Analitzant la foto del ${tab === 'flanc' ? 'flanc' : 'dibuix'}…`}
            className="mx-auto w-full max-w-[39dvh] rounded-2xl border border-line shadow-[0_18px_40px_-24px_rgb(0_0_0/0.9)] lg:max-w-[420px]"
          >
            <CaptureGuide
              mode={tab}
              hint={
                tab === 'dibuix'
                  ? `Zona ${ZONE_LABEL[zone].toLowerCase()}: moneda d'1 € vertical dins del solc, càmera de cara i sense zoom`
                  : undefined
              }
            >
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt={tab === 'flanc' ? 'Última foto del flanc' : `Foto del dibuix: zona ${ZONE_LABEL[zone].toLowerCase()}`}
                  className="h-full w-full object-cover"
                />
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
            {showProblem ? (
              <StateMessage
                tone="error"
                title={
                  review
                    ? 'Falten camps del flanc'
                    : jobError
                      ? "L'anàlisi no s'ha completat"
                      : failures.length > 1
                        ? 'Falten zones per llegir'
                        : 'Falta llegir una zona'
                }
                className="mt-3"
                action={
                  review ? (
                    <Button variant="secondary" icon={<Pencil className="size-4" aria-hidden />} onClick={() => openCorrection(review)}>
                      Completar a mà
                    </Button>
                  ) : failure?.zone && treadComplete ? (
                    <Button
                      variant="secondary"
                      icon={<Camera className="size-4" aria-hidden />}
                      onClick={() => {
                        setZone(failure.zone as TreadZoneKey)
                        openCamera()
                      }}
                    >
                      {`Repetir ${ZONE_LABEL[failure.zone].toLowerCase()}`}
                    </Button>
                  ) : jobError && isTransientError(jobError) ? (
                    <Button
                      variant="secondary"
                      icon={<RotateCcw className="size-4" aria-hidden />}
                      onClick={() => job && retry(job.key)}
                    >
                      Tornar a provar
                    </Button>
                  ) : undefined
                }
              >
                {failures.length > 0 ? (
                  <ul className="flex flex-col gap-1.5">
                    {failures.map((item) => (
                      <li key={item.zone ?? 'general'}>
                        {item.zone && <strong className="text-fg">{`Zona ${ZONE_LABEL[item.zone].toLowerCase()}: `}</strong>}
                        {item.advice}
                      </li>
                    ))}
                  </ul>
                ) : (
                  error
                )}
              </StateMessage>
            ) : (
              <p className="mt-2 text-xs leading-[18px] text-muted">
                {analyzing
                  ? 'Analitzant la foto. Pots passar a la roda següent sense esperar.'
                  : tab === 'dibuix' && treadCapturing
                    ? `Fes una foto de cada zona. Quan hi siguin les ${TREAD_IMAGE_COUNT}, s'analitzen juntes en segon pla.`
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

      <CameraViewfinder
        open={viewfinderOpen}
        mode={tab}
        title={
          tab === 'flanc'
            ? `${wheel} · Flanc`
            : `${wheel} · Dibuix · ${ZONE_LABEL[zone]} (${treadComplete ? TREAD_IMAGE_COUNT : treadCount + 1}/${TREAD_IMAGE_COUNT})`
        }
        hint={
          tab === 'dibuix'
            ? `Zona ${ZONE_LABEL[zone].toLowerCase()}: moneda d'1 € vertical dins del solc i dins del cercle. Lent a l'altura de la goma i sense zoom. Si la goma queda al costat, gira la guia.`
            : undefined
        }
        progress={
          tab === 'dibuix' && (
            <ol className="flex gap-2" aria-label="Zones del dibuix">
              {TREAD_ZONE_ORDER.map((key) => (
                <li
                  key={key}
                  aria-current={key === zone ? 'step' : undefined}
                  className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                    key === zone ? 'border-white text-white' : 'border-white/25 text-white/60'
                  }`}
                >
                  {treadShots[key] && <Check className="size-3.5" aria-label="Foto feta" />}
                  {ZONE_LABEL[key]}
                </li>
              ))}
            </ol>
          )
        }
        onCapture={onViewfinderCapture}
        onClose={() => setViewfinderOpen(false)}
        onUseNativeCamera={openNativeCamera}
        onUseGallery={openGallery}
        rubberSide={tab === 'dibuix' ? rubberSide : undefined}
        onRotateGuide={tab === 'dibuix' ? () => setRubberSide((side) => nextRubberSide(side)) : undefined}
      />

      <CorrectionSheet
        wheel={correcting ? wheel : null}
        initialKind={tab}
        sidewallReview={sidewallReview}
        onClose={() => setCorrecting(false)}
      />
    </AppShell>
  )
}
