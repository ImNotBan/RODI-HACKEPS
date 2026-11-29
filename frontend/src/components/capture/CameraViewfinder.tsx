import { Camera, Flashlight, FlashlightOff, ImageUp, LoaderCircle, RotateCcw, RotateCw, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useCameraStream } from '../../hooks/useCameraStream'
import { useTireAlignment } from '../../hooks/useTireAlignment'
import { fitFrame, RUBBER_SIDE_LABEL, type RubberSide } from '../../lib/camera-frame'
import { Button } from '../ui/Button'
import { DEFAULT_HINT, GuideOverlay, type CaptureMode } from './CaptureGuide'

interface CameraViewfinderProps {
  open: boolean
  mode: CaptureMode
  /** Títol de la barra superior, p. ex. «FL · Flanc». */
  title: string
  hint?: string
  /** Contingut sota el marc, p. ex. les zones del dibuix ja fetes. */
  progress?: ReactNode
  /** Rep cada foto feta. El visor no es tanca sol: ho decideix qui l'obre. */
  onCapture: (file: File) => void | Promise<void>
  onClose: () => void
  /** Obre la càmera nativa del mòbil (input capture) quan el visor no és possible. */
  onUseNativeCamera: () => void
  /** Obre la galeria del mòbil (input d'imatge sense capture). */
  onUseGallery: () => void
  /** Costat on queda la goma a la imatge (només dibuix). */
  rubberSide?: RubberSide
  /** Gira la guia un quart de volta; si no es passa, no es mostra el botó. */
  onRotateGuide?: () => void
}

/**
 * Visor a pantalla completa: càmera posterior en directe amb la guia a sobre (FR-04).
 * El recepcionista encaixa el text del flanc o la moneda dins de la guia abans de fer la
 * foto, i la foto és exactament el marc que veu. Si la càmera no s'obre, ofereix la
 * càmera nativa o una imatge de la galeria.
 */
export function CameraViewfinder(props: CameraViewfinderProps) {
  if (!props.open) return null
  return createPortal(<Viewfinder {...props} />, document.body)
}

function Viewfinder({
  mode,
  title,
  hint,
  progress,
  onCapture,
  onClose,
  onUseNativeCamera,
  onUseGallery,
  rubberSide = 'bottom',
  onRotateGuide,
}: CameraViewfinderProps) {
  const camera = useCameraStream()
  const { start, stop } = camera
  const stageRef = useRef<HTMLDivElement>(null)
  const shutterRef = useRef<HTMLButtonElement>(null)
  const [frame, setFrame] = useState({ width: 0, height: 0 })
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState(false)
  const [captureError, setCaptureError] = useState<string | null>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  // La càmera s'obre en mostrar el visor i s'allibera en tancar-lo.
  useEffect(() => {
    void start()
    return stop
  }, [start, stop])

  // Marc 3:4 tan gran com permeti la pantalla.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const measure = () => setFrame(fitFrame(stage.clientWidth, stage.clientHeight))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  // Diàleg modal: fons bloquejat, Escape tanca i el focus torna on era.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const previousFocus = document.activeElement as HTMLElement | null
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus?.({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (camera.status === 'live') shutterRef.current?.focus({ preventScroll: true })
  }, [camera.status])

  const takePhoto = async () => {
    if (busy || camera.status !== 'live') return
    setBusy(true)
    setCaptureError(null)
    setFlash(true)
    window.setTimeout(() => setFlash(false), 220)
    try {
      const file = await camera.capture(`${mode}-${Date.now()}.jpg`)
      // Confirmació tàctil lleu, si el dispositiu ho permet (Android; iOS l'ignora).
      navigator.vibrate?.(10)
      await onCapture(file)
    } catch {
      setCaptureError("No s'ha pogut fer la foto. Torna-ho a provar.")
    } finally {
      setBusy(false)
    }
  }

  const live = camera.status === 'live'
  const failed = camera.status === 'error'
  // Flanc: el cercle es posa verd quan el pneumàtic sencer hi encaixa (FR-04).
  const tireAligned = useTireAlignment(camera.sampleFrame, mode === 'flanc' && live)
  // El selector natiu pot suspendre la pàgina: alliberem càmera i llanterna abans d'obrir-lo.
  const useNativeCamera = () => {
    stop()
    onUseNativeCamera()
  }
  const useGallery = () => {
    stop()
    onUseGallery()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Càmera · ${title}`}
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
    >
      <header className="flex items-center gap-2 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Tancar la càmera"
          className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10"
        >
          <X className="size-6" aria-hidden />
        </button>
        <p className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{title}</p>
        {onRotateGuide && (
          <button
            type="button"
            onClick={onRotateGuide}
            aria-label={`Girar la guia (ara la goma és ${RUBBER_SIDE_LABEL[rubberSide]})`}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm hover:bg-white/10"
          >
            <RotateCw className="size-5" aria-hidden />
            Girar guia
          </button>
        )}
        {camera.torchAvailable && (
          <button
            type="button"
            onClick={() => void camera.setTorch(!camera.torchOn)}
            aria-pressed={camera.torchOn}
            aria-label={camera.torchOn ? 'Apagar la llanterna' : 'Encendre la llanterna'}
            className={`grid size-11 shrink-0 place-items-center rounded-full ${camera.torchOn ? 'bg-white text-black' : 'hover:bg-white/10'}`}
          >
            {camera.torchOn ? <Flashlight className="size-5" aria-hidden /> : <FlashlightOff className="size-5" aria-hidden />}
          </button>
        )}
      </header>

      <div ref={stageRef} className="relative flex min-h-0 flex-1 items-center justify-center px-3">
        <div className="relative overflow-hidden rounded-2xl bg-neutral-950" style={{ width: frame.width, height: frame.height }}>
          <video
            ref={camera.videoRef}
            autoPlay
            muted
            playsInline
            aria-label="Vista de la càmera"
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${live ? 'opacity-100' : 'opacity-0'}`}
          />
          {!failed && <GuideOverlay mode={mode} rubberSide={rubberSide} aligned={tireAligned} />}
          {mode === 'flanc' && (
            <p role="status" className="sr-only">
              {tireAligned ? 'Pneumàtic alineat amb la guia. Pots fer la foto.' : ''}
            </p>
          )}

          {camera.status === 'starting' && (
            <p role="status" className="absolute inset-x-0 bottom-6 flex items-center justify-center gap-2 text-sm text-white/80">
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              Obrint la càmera…
            </p>
          )}

          {failed && (
            <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
              <p className="text-base font-semibold">No s'ha pogut obrir la càmera</p>
              <p className="text-sm text-white/75">{camera.error}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" icon={<Camera className="size-4" aria-hidden />} onClick={useNativeCamera}>
                  Càmera del mòbil
                </Button>
                <Button variant="secondary" icon={<ImageUp className="size-4" aria-hidden />} onClick={useGallery}>
                  Galeria
                </Button>
                <Button variant="secondary" icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => void start()}>
                  Tornar a provar
                </Button>
              </div>
            </div>
          )}

          {flash && <div aria-hidden className="pointer-events-none absolute inset-0 animate-shutter bg-white motion-reduce:hidden" />}
        </div>
      </div>

      <div className="flex flex-col items-center gap-2 px-4 pt-3">
        <p className="max-w-md text-center text-sm text-white/90">{hint ?? DEFAULT_HINT[mode]}</p>
        {progress}
        {captureError && (
          <p role="alert" className="text-sm text-crit">
            {captureError}
          </p>
        )}
      </div>

      <footer className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={useNativeCamera}
          className="min-h-11 justify-self-start rounded-lg px-2 text-sm text-white/80 underline-offset-4 hover:text-white hover:underline"
        >
          Càmera del mòbil
        </button>
        <button
          ref={shutterRef}
          type="button"
          onClick={() => void takePhoto()}
          disabled={!live || busy}
          aria-label="Fer la foto"
          className="grid size-[76px] place-items-center rounded-full border-4 border-white transition-transform duration-150 active:scale-95 disabled:opacity-40"
        >
          <span className="grid size-[58px] place-items-center rounded-full bg-white text-black">
            {busy && <LoaderCircle className="size-6 animate-spin" aria-hidden />}
          </span>
        </button>
        <button
          type="button"
          onClick={useGallery}
          className="inline-flex min-h-11 items-center justify-self-end gap-1.5 rounded-lg px-2 text-sm text-white/80 underline-offset-4 hover:text-white hover:underline"
        >
          <ImageUp className="size-4" aria-hidden />
          Galeria
        </button>
      </footer>
    </div>
  )
}
