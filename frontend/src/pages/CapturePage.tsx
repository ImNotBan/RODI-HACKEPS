import { ArrowRight, Camera, Check, ImageUp, Pencil, RotateCcw, SkipForward } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { StatusBadge } from '../components/ui/StatusBadge'
import type { VisualStatus } from '../components/ui/status'
import { CaptureGuide, type CaptureMode } from '../components/capture/CaptureGuide'
import { CameraViewfinder } from '../components/capture/CameraViewfinder'
import { ScanOverlay } from '../components/capture/ScanOverlay'
import { StateMessage } from '../components/ui/StateMessage'
import { toast } from '../components/ui/Toast'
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
  getMockInspection,
  TREAD_IMAGE_COUNT,
  TREAD_ZONE_ORDER,
  type TreadZoneKey,
} from '../services/inspection.service'
import { isTransientError, useAnalysisQueue, type AnalysisJob } from '../store/analysis-queue.store'
import { useCompletedWheelCount, useInspectionStore, useWheelProgress } from '../store/inspection.store'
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
 * Recupera les fotos que la cua conserva després d'un error o resultat parcial. Les zones que
 * han fallat s'ometen: així, si n'hi ha dues, no es reenvia res fins que totes dues siguin noves.
 */
const retainedTreadShots = (
  job: AnalysisJob | undefined,
  failedZones: readonly TreadZoneKey[] = [],
  clearAll = false,
): TreadShots => {
  if (clearAll || job?.files.length !== TREAD_IMAGE_COUNT) return {}
  const failed = new Set(failedZones)
  return Object.fromEntries(
    TREAD_ZONE_ORDER.flatMap((zone, index) => failed.has(zone) ? [] : [[zone, job.files[index]]]),
  ) as TreadShots
}

/**
 * 4 · Escaneig i anàlisi, amb pestanyes Flanc / Dibuix.
 *
 * Cada foto s'envia a la cua d'anàlisi en fer-la; el recepcionista pot passar a la roda
 * següent sense esperar el resultat.
 * El dibuix necessita tres fotos, una per zona (interior, centre i exterior), que s'envien
 * juntes i en aquest ordre quan hi són totes (docs/api.md · POST /api/analyze/tread).
 * Quan s'han repetit totes les zones fallides, es tornen a enviar les tres.
 *
 * La càmera s'obre al visor de l'app amb la guia a sobre (CameraViewfinder), perquè el text
 * del flanc o la moneda s'encaixin abans de fer la foto. Sense HTTPS, o si el visor falla,
 * el visor ho explica i ofereix la càmera nativa del mòbil.
 */
export function CapturePage() {
  const [params] = useSearchParams()
  const location = useLocation()
  const requested = params.get('roda')
  const wheel: WheelId = WHEEL_IDS.find((id) => id === requested) ?? CAPTURE_ORDER[0]
  const requestedType = params.get('tipus')
  const initialTab: CaptureMode | undefined = requestedType === 'flanc' || requestedType === 'dibuix' ? requestedType : undefined
  const requestedZone = params.get('zona')
  const initialZone = TREAD_ZONE_ORDER.find((candidate) => candidate === requestedZone)
  const focusProblem = Boolean((location.state as { focusAnalysisProblem?: boolean } | null)?.focusAnalysisProblem)
  // La clau també inclou el focus del toast: navegar a una roda ja oberta aplica pestanya i zona.
  return (
    <WheelCapture
      key={`${wheel}:${initialTab ?? 'auto'}:${initialZone ?? 'auto'}:${location.key}`}
      wheel={wheel}
      initialTab={initialTab}
      initialZone={initialZone}
      focusProblem={focusProblem}
    />
  )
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

interface WheelCaptureProps {
  wheel: WheelId
  initialTab?: CaptureMode
  initialZone?: TreadZoneKey
  focusProblem?: boolean
}

function WheelCapture({ wheel, initialTab, initialZone, focusProblem = false }: WheelCaptureProps) {
  const navigate = useNavigate()
  const views = useWheelViews()
  const view: WheelView = views[wheel]
  const { enqueueSidewall, enqueueTread, retry, cancel } = useAnalysisQueue()
  const completedWheels = useCompletedWheelCount()
  const wheelProgress = useWheelProgress(wheel)
  const loadDemoWheel = useInspectionStore((state) => state.loadDemoWheel)

  const treadCorrected = view.tire.tread.source === 'manual' || view.tire.tread.source === 'mixed'
  const initialTreadFailures = treadCorrected
    ? []
    : view.treadJob?.status === 'error'
      ? treadFailures(view.treadJob.error)
      : zoneFailures(view.tire.tread.failedZones)
  const sidewallCorrected = view.tire.sidewall.source === 'manual' || view.tire.sidewall.source === 'mixed'
  const sidewallFailed = view.sidewallJob?.status === 'error' && !sidewallCorrected
  const failedTreadZones = initialTreadFailures.flatMap((failure) =>
    failure.zone ? [failure.zone] : [],
  )
  const hasUnscopedTreadFailure = initialTreadFailures.some((failure) => failure.zone === null)
  const [tab, setTab] = useState<CaptureMode>(() =>
    initialTab
      ?? (sidewallFailed
        ? 'flanc'
        : initialTreadFailures.length > 0 || (view.sidewallCaptured && !view.treadCaptured)
          ? 'dibuix'
          : 'flanc'),
  )
  const [treadShots, setTreadShots] = useState<TreadShots>(() =>
    retainedTreadShots(view.treadJob, failedTreadZones, hasUnscopedTreadFailure),
  )
  /** Zona on anirà la propera foto del dibuix (i la que es previsualitza). */
  const [zone, setZone] = useState<TreadZoneKey>(() => initialZone ?? initialTreadFailures[0]?.zone ?? TREAD_ZONE_ORDER[0])
  const [correcting, setCorrecting] = useState(false)
  const [sidewallReview, setSidewallReview] = useState<SidewallCorrectionRequiredDetail | null>(null)
  const [viewfinderOpen, setViewfinderOpen] = useState(false)
  const [loadingDemo, setLoadingDemo] = useState(false)
  const demoRequest = useRef<AbortController | null>(null)
  /** On queda la goma a la imatge del dibuix: depèn de com s'aguanta el mòbil. */
  const [rubberSide, setRubberSide] = useState<RubberSide>('bottom')

  const sidewallPhoto = usePhotoCapture({
    onSelect: (file) => {
      enqueueSidewall(wheel, file)
      toast('Foto del flanc guardada')
      setTab('dibuix')
    },
  })
  const treadPhoto = usePhotoCapture({
    onSelect: (file) => {
      const shots = { ...treadShots, [zone]: file }
      toast('Foto guardada')
      setTreadShots(shots)
      const missing = firstMissingZone(shots)
      if (missing) setZone(missing)
      else enqueueTread(wheel, TREAD_ZONE_ORDER.map((key) => shots[key] as File))
    },
  })

  const failureSignature = initialTreadFailures.length > 0
    ? failedTreadZones.join(',') || 'all'
    : ''
  const failureEvent = failureSignature && !treadCorrected
    ? view.treadJob?.status === 'error'
      ? `${view.treadJob.token}:error:${failureSignature}`
      : view.treadJob?.status === 'done'
        ? `${view.treadJob.token}:partial:${failureSignature}`
        : !view.treadJob
          ? `persisted:${failureSignature}`
          : null
    : null

  // Una fallada també pot arribar mentre aquesta pantalla continua oberta.
  useEffect(() => {
    if (!failureEvent) return
    setTreadShots((current) => {
      if (hasUnscopedTreadFailure) return {}
      const next = { ...current }
      for (const failed of failedTreadZones) delete next[failed]
      return next
    })
    const focusZone = initialZone ?? failedTreadZones[0]
    if (focusZone) setZone(focusZone)
  }, [failureEvent])

  // Quan l'anàlisi ja és completa o hi ha correcció manual, allibera els File locals.
  useEffect(() => {
    const completed = view.treadJob?.status === 'done' && view.treadJob.files.length === 0
    if (!completed && !treadCorrected) return
    setTreadShots({})
    treadPhoto.clear()
  }, [treadCorrected, treadPhoto.clear, view.treadJob?.files.length, view.treadJob?.status])
  const photo = tab === 'flanc' ? sidewallPhoto : treadPhoto
  const treadPreview = useObjectUrl(treadShots[zone])
  const previewUrl = tab === 'flanc' ? sidewallPhoto.previewUrl : treadPreview

  const next = nextUncapturedWheel(views, CAPTURE_ORDER, wheel)
  const goNext = () => navigate(next ? `${ROUTES.capture}?roda=${next}` : ROUTES.tires)
  const nextLabel = next ? `Següent: ${WHEEL_POSITIONS[next].label.toLowerCase()}` : 'Tornar a pneumàtics'
  // La primera roda s'ha de completar amb captura o correcció; després, la demo pot sintetitzar la resta.
  const canSkipAnalysis = completedWheels > 0 && !wheelProgress.complete

  const skipAnalysisWithDemoData = async () => {
    demoRequest.current?.abort()
    const controller = new AbortController()
    const generation = useInspectionStore.getState().generation
    demoRequest.current = controller
    setLoadingDemo(true)
    try {
      const demo = await getMockInspection({ signal: controller.signal })
      // No injecta dades ni navega si mentrestant s'ha abandonat o reiniciat la inspecció.
      if (controller.signal.aborted || useInspectionStore.getState().generation !== generation) return
      // Primer valida i aplica la fixture; una resposta invàlida no ha de cancel·lar cap feina útil.
      loadDemoWheel(wheel, demo)
      // Després elimina les feines perquè una resposta real tardana no sobreescrigui el mock.
      cancel(`${wheel}:sidewall`)
      cancel(`${wheel}:tread`)
      toast(`Roda ${WHEEL_POSITIONS[wheel].label.toLowerCase()} completada amb dades simulades.`, {
        id: 'demo-wheel-skip',
        title: 'Mode demo',
        tone: 'info',
        durationMs: 5_000,
      })
      goNext()
    } catch {
      if (controller.signal.aborted) return
      toast("No s'han pogut carregar les dades simulades. Comprova el backend i torna-ho a provar.", {
        title: 'Mode demo',
        tone: 'error',
      })
    } finally {
      if (demoRequest.current === controller) {
        demoRequest.current = null
        if (!controller.signal.aborted) setLoadingDemo(false)
      }
    }
  }

  useEffect(() => () => demoRequest.current?.abort(), [])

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
  const treadJobError = view.treadJob?.status === 'error' && !treadCorrected ? view.treadJob.error : null
  const knownTreadFailures = treadJobError
    ? treadFailures(treadJobError)
    : treadCorrected
      ? []
      : zoneFailures(view.tire.tread.failedZones)
  /** Fotos a mig fer, absents o perdudes després d'una fallada: cal capturar les que falten. */
  const treadCapturing = !treadComplete
    && (treadCount > 0 || !view.treadCaptured || Boolean(treadJobError) || knownTreadFailures.length > 0)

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
  const failures = tab !== 'dibuix' || analyzing ? [] : knownTreadFailures
  const failure = failures[0] ?? null
  const showProblem = Boolean(jobError) || failures.length > 0

  useEffect(() => {
    if (!focusProblem || !showProblem) return
    requestAnimationFrame(() => document.getElementById('wheel-analysis-problem')?.focus())
  }, [focusProblem, showProblem])

  const openCorrection = (withReview: SidewallCorrectionRequiredDetail | null = null) => {
    setSidewallReview(withReview)
    setCorrecting(true)
  }

  /** «Fes la foto de l'interior (1/3)»: el botó diu què fa. */
  const zonePhrase: Record<TreadZoneKey, string> = { inner: "de l'interior", center: 'del centre', outer: "de l'exterior" }

  let primary
  if (tab === 'flanc') {
    primary = (
      <Button variant="primary" size="lg" icon={<Camera className="size-5" aria-hidden />} onClick={openCamera}>
        {view.sidewallCaptured ? 'Repetir la foto del flanc' : 'Fes la foto del flanc'}
      </Button>
    )
  } else if (treadCapturing) {
    const repeatingZone = knownTreadFailures.some((item) => item.zone === zone)
    primary = (
      <Button variant="primary" size="lg" icon={<Camera className="size-5" aria-hidden />} onClick={openCamera}>
        {repeatingZone
          ? `Repetir ${ZONE_LABEL[zone].toLowerCase()}`
          : `Fes la foto ${zonePhrase[zone]} (${treadCount + 1}/${TREAD_IMAGE_COUNT})`}
      </Button>
    )
  } else {
    primary = (
      <Button variant="primary" size="lg" icon={<ArrowRight className="size-5" aria-hidden />} onClick={goNext}>
        {nextLabel}
      </Button>
    )
  }

  const mock = tab === 'flanc' ? view.tire.sidewall.mock : view.tire.tread.mock

  return (
    <AppShell
      route="capture"
      title={`Roda ${wheel}`}
      // Sense «Saltar secció»: des d'una roda saltava tots els pneumàtics que queden. Per sortir,
      // la fletxa enrere torna a la llista de pneumàtics, que sí que té el salt de secció.
      skippable={false}
      primary={primary}
      secondary={
        <>
          {canSkipAnalysis && (
            <Button
              variant="link"
              className="w-full min-w-full basis-full whitespace-nowrap lg:w-auto lg:min-w-0 lg:basis-auto"
              icon={<SkipForward className="size-4" aria-hidden />}
              loading={loadingDemo}
              onClick={() => void skipAnalysisWithDemoData()}
              aria-label="Saltar anàlisi i carregar dades simulades per a aquesta roda"
            >
              {loadingDemo ? 'Carregant demo…' : 'Saltar anàlisi (demo)'}
            </Button>
          )}
          {tab === 'dibuix' && !treadCapturing && (
            <Button
              variant="link"
              icon={<RotateCcw className="size-4" aria-hidden />}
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
          <Button variant="link" icon={<ImageUp className="size-4" aria-hidden />} onClick={photo.openGallery}>
            Galeria
          </Button>
          {/* Edmon: whitespace-nowrap perquè «A mà» no es parteixi en dues línies amb quatre accions a 390 px */}
          <Button variant="link" className="whitespace-nowrap" icon={<Pencil className="size-4" aria-hidden />} onClick={() => openCorrection()} aria-label="Introduir a mà">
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

      <div className="mx-auto grid w-full max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <div className="flex flex-col gap-3">
          <p className="text-center text-sm text-muted">{WHEEL_POSITIONS[wheel].label}</p>
          <div role="tablist" aria-label="Tipus de foto" className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] bg-bg-2 p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`pressable min-h-11 rounded-[9px] text-[15px] font-semibold ${
                  tab === t.id ? 'bg-surface-3 text-fg shadow-card' : 'text-muted hover:text-fg-2'
                }`}
              >
                {t.label}
                {(t.id === 'flanc' ? view.sidewallCaptured : view.treadCaptured) && (
                  <Check className="ml-1.5 inline size-4 align-[-3px] text-fg-2" aria-label="fet" />
                )}
              </button>
            ))}
          </div>

          {tab === 'dibuix' && (
            <div role="group" aria-label="Zona del dibuix" className="grid grid-cols-3 gap-2">
              {TREAD_ZONE_ORDER.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={zone === key}
                  onClick={() => setZone(key)}
                  className={`pressable flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border text-sm font-semibold ${
                    zone === key ? 'border-rodi text-fg' : 'border-line-2 text-muted hover:text-fg-2'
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
            className="mx-auto w-full max-w-[min(100%,36dvh)] rounded-[var(--radius-card)] border border-line lg:max-w-[440px]"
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

        <div className="flex flex-col gap-5">
          <section aria-label={`Anàlisi del ${tab === 'flanc' ? 'flanc' : 'dibuix'}`} className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <p className="label-caps">Anàlisi</p>
              <StatusBadge status={badge.status} label={badge.label} size="sm" />
            </div>
            {showProblem ? (
              <StateMessage
                id="wheel-analysis-problem"
                tabIndex={-1}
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
                  // Edmon: si l'anàlisi falla, la correcció manual (FR-09) és al costat de l'error,
                  // no només al peu: a la demo en directe no cal buscar-la.
                  <div className="flex flex-wrap gap-2">
                  {review ? (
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
                  ) : null}
                  {!review && (
                    <Button variant="secondary" icon={<Pencil className="size-4" aria-hidden />} onClick={() => openCorrection()}>
                      Introduir a mà
                    </Button>
                  )}
                  </div>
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
              <p className="text-[13px] leading-5 text-muted">
                {analyzing
                  ? 'Analitzant. Pots passar a la roda següent sense esperar.'
                  : tab === 'dibuix' && treadCapturing
                    ? `Una foto per zona. Amb les ${TREAD_IMAGE_COUNT}, s'analitzen juntes en segon pla.`
                    : "Cada foto s'analitza en segon pla mentre passes a la següent."}
              </p>
            )}
            {mock && <p className="text-xs text-muted">Resultat simulat: encara no prové de l'algoritme real.</p>}
          </section>

          {tab === 'dibuix' ? (
            <TreadZones
              zones={treadZonesVisual(view.tire.tread, view.treadBusy)}
              overall={view.tire.tread.status ? view.status : undefined}
              compact
            />
          ) : (
            <section aria-labelledby="capture-flanc">
              <p id="capture-flanc" className="label-caps mb-1">
                Dades del flanc
              </p>
              <dl className="grid grid-cols-2 gap-x-6">
                {sidewallFieldsVisual(view.tire.sidewall).map((f) => (
                  <div key={f.label} className="flex min-h-11 min-w-0 items-center justify-between gap-2 border-b border-line">
                    <dt className="truncate text-sm text-muted">{f.label}</dt>
                    <dd className={`num flex items-center gap-1 text-[15px] ${f.value ? 'text-fg' : 'text-muted'}`}>
                      {f.value ?? '—'}
                      {f.manual && <Pencil className="size-3.5 text-fg-2" aria-label="Introduït a mà" />}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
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
