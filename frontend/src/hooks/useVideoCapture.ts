/**
 * Vídeo de la volta de 360° per a l'anàlisi de danys (FR-07).
 *
 * Tres maneres d'obtenir el vídeo, de més a menys guiada:
 * 1. Gravació dins de l'app (MediaRecorder + getUserMedia, càmera posterior, sense àudio),
 *    amb previsualització en directe i límit de durada. Necessita HTTPS al mòbil.
 * 2. Càmera nativa: <input type="file" accept="video/*" capture="environment">.
 * 3. Galeria o fitxer: el mateix input sense capture. És el camí garantit.
 *
 * submit() envia el vídeo a la cua d'anàlisi (POST /api/analyze/damages) i el resultat
 * arriba a useInspectionStore().damages. El recepcionista pot continuar sense esperar.
 *
 * El vídeo només viu en memòria (aquest estat i la cua); no es persisteix.
 *
 * Ús:
 *   const video = useVideoCapture()
 *   <video ref={video.liveVideoRef} autoPlay muted playsInline />   // durant la gravació
 *   <input {...video.nativeInputProps} /> <input {...video.galleryInputProps} />
 *   video.canRecordInApp ? video.startRecording() : video.openNativeRecorder()
 *   video.stopRecording(); video.submit()
 *   video.analysis?.status   // pending | processing | done | error
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type RefObject,
} from 'react'
import { DAMAGE_VIDEO_MAX_BYTES, uploadSizeError } from '../services/upload-limits'
import { useAnalysisJob, useAnalysisQueue, type AnalysisJob } from '../store/analysis-queue.store'

export interface UseVideoCaptureOptions {
  /** Durada màxima de la gravació dins de l'app. Per defecte, 90 s. */
  maxDurationMs?: number
}

type HiddenFileInputProps = InputHTMLAttributes<HTMLInputElement> & {
  ref: RefObject<HTMLInputElement | null>
}

export interface VideoCapture {
  file: File | null
  previewUrl: string | null
  error: string | null
  /** MediaRecorder i getUserMedia disponibles (context segur). Si és false, cal fer servir l'input. */
  canRecordInApp: boolean
  recording: boolean
  elapsedMs: number
  /** Callback ref per al <video> de previsualització en directe. */
  liveVideoRef: (element: HTMLVideoElement | null) => void
  startRecording: () => Promise<void>
  stopRecording: () => void
  openNativeRecorder: () => void
  openGallery: () => void
  clear: () => void
  /** Envia el vídeo actual a la cua d'anàlisi. Retorna false si no n'hi ha cap. */
  submit: () => boolean
  /** Feina de la cua per al vídeo de danys, si se n'ha enviat algun. */
  analysis: AnalysisJob | undefined
  nativeInputProps: HiddenFileInputProps
  galleryInputProps: HiddenFileInputProps
}

const DEFAULT_MAX_DURATION_MS = 90_000
/**
 * Gravació dins de l'app: 1080p si la càmera ho permet (sense demanar-ho, molts mòbils graven
 * a 640×480 i les ratllades no es veuen) i ~5 Mbps, perquè 90 s quedin al voltant de 60 MB,
 * lluny del límit de 250 MB del backend.
 */
const VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  facingMode: { ideal: 'environment' },
  width: { ideal: 1920 },
  height: { ideal: 1080 },
  frameRate: { ideal: 30, max: 30 },
}
const VIDEO_BITS_PER_SECOND = 5_000_000
const MIME_CANDIDATES = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined
  }
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type))
}

function canRecord(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    typeof MediaRecorder !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  )
}

function describeMediaError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : ''
  switch (name) {
    case 'NotAllowedError':
      return "No s'ha donat permís per fer servir la càmera. Pots carregar un vídeo des de la galeria."
    case 'NotFoundError':
    case 'OverconstrainedError':
      return "No s'ha trobat cap càmera disponible. Pots carregar un vídeo des de la galeria."
    case 'NotReadableError':
      return 'Una altra aplicació està fent servir la càmera.'
    default:
      return "No s'ha pogut iniciar la gravació. Pots carregar un vídeo des de la galeria."
  }
}

export function useVideoCapture({ maxDurationMs = DEFAULT_MAX_DURATION_MS }: UseVideoCaptureOptions = {}): VideoCapture {
  const nativeRef = useRef<HTMLInputElement | null>(null)
  const galleryRef = useRef<HTMLInputElement | null>(null)
  const liveElementRef = useRef<HTMLVideoElement | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** Hi ha un startRecording esperant getUserMedia: evita obrir dues càmeres amb dos tocs. */
  const startingRef = useRef(false)
  const mountedRef = useRef(true)

  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [elapsedMs, setElapsedMs] = useState(0)

  const enqueueDamages = useAnalysisQueue((state) => state.enqueueDamages)
  const analysis = useAnalysisJob({ kind: 'damages' })

  // Previsualització del vídeo triat o gravat.
  useEffect(() => {
    if (!file) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  // Comptador de temps durant la gravació.
  useEffect(() => {
    if (startedAt === null) return
    const interval = setInterval(() => setElapsedMs(Date.now() - startedAt), 250)
    return () => clearInterval(interval)
  }, [startedAt])

  const releaseCamera = useCallback(() => {
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current)
    stopTimerRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (liveElementRef.current) liveElementRef.current.srcObject = null
  }, [])

  // En desmuntar: s'atura la gravació i s'allibera la càmera sense desar res.
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      const recorder = recorderRef.current
      if (recorder) {
        recorder.ondataavailable = null
        recorder.onstop = null
        if (recorder.state !== 'inactive') recorder.stop()
      }
      recorderRef.current = null
      releaseCamera()
    }
  }, [releaseCamera])

  const liveVideoRef = useCallback((element: HTMLVideoElement | null) => {
    liveElementRef.current = element
    if (element) element.srcObject = streamRef.current
  }, [])

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') recorder.stop()
  }, [])

  const startRecording = useCallback(async () => {
    if (recorderRef.current || startingRef.current) return
    if (!canRecord()) {
      setError('Aquest navegador no permet gravar dins de l’app. Fes servir la càmera o la galeria.')
      return
    }
    setError(null)
    startingRef.current = true
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: VIDEO_CONSTRAINTS, audio: false })
      // Si l'usuari ha sortit de la pantalla mentre s'obria la càmera, s'apaga i no es grava res.
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = stream
      if (liveElementRef.current) liveElementRef.current.srcObject = stream

      const mimeType = pickMimeType()
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: VIDEO_BITS_PER_SECOND,
      })
      const chunks: Blob[] = []
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data)
      }
      recorder.onstop = () => {
        const type = (recorder.mimeType || mimeType || 'video/webm').split(';')[0]
        const extension = type === 'video/mp4' ? 'mp4' : 'webm'
        recorderRef.current = null
        setRecording(false)
        setStartedAt(null)
        releaseCamera()
        if (chunks.length === 0) {
          setError("La gravació és buida. Torna-ho a provar o carrega un vídeo.")
          return
        }
        const recorded = new File(chunks, `volta-360.${extension}`, { type })
        const tooLarge = uploadSizeError(recorded, DAMAGE_VIDEO_MAX_BYTES, 'vídeo')
        if (tooLarge) {
          setError(tooLarge)
          return
        }
        setFile(recorded)
      }

      recorderRef.current = recorder
      recorder.start(1000) // trossos d'1 s: no es perd tot si el navegador talla la gravació
      setRecording(true)
      setElapsedMs(0)
      setStartedAt(Date.now())
      stopTimerRef.current = setTimeout(() => stopRecording(), maxDurationMs)
    } catch (caught) {
      releaseCamera()
      recorderRef.current = null
      if (mountedRef.current) setError(describeMediaError(caught))
    } finally {
      startingRef.current = false
    }
  }, [maxDurationMs, releaseCamera, stopRecording])

  const handleChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!selected) return
    if (!selected.type.startsWith('video/')) {
      setError('El fitxer seleccionat no és un vídeo.')
      return
    }
    // Un vídeo 4K de la càmera nativa pot superar el límit: millor saber-ho abans de pujar-lo.
    const tooLarge = uploadSizeError(selected, DAMAGE_VIDEO_MAX_BYTES, 'vídeo')
    if (tooLarge) {
      setError(tooLarge)
      return
    }
    setError(null)
    setFile(selected)
  }, [])

  const openNativeRecorder = useCallback(() => nativeRef.current?.click(), [])
  const openGallery = useCallback(() => galleryRef.current?.click(), [])
  const clear = useCallback(() => {
    setFile(null)
    setError(null)
  }, [])

  const submit = useCallback(() => {
    if (!file) return false
    enqueueDamages(file)
    return true
  }, [enqueueDamages, file])

  return {
    file,
    previewUrl,
    error,
    canRecordInApp: canRecord(),
    recording,
    elapsedMs,
    liveVideoRef,
    startRecording,
    stopRecording,
    openNativeRecorder,
    openGallery,
    clear,
    submit,
    analysis,
    nativeInputProps: {
      ref: nativeRef,
      type: 'file',
      accept: 'video/*',
      capture: 'environment',
      hidden: true,
      onChange: handleChange,
    },
    galleryInputProps: {
      ref: galleryRef,
      type: 'file',
      accept: 'video/*',
      hidden: true,
      onChange: handleChange,
    },
  }
}
