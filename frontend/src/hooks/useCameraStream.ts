/**
 * Càmera posterior en directe per al visor de fotos amb guia.
 *
 * - start() obre la càmera amb getUserMedia (cal HTTPS al mòbil) i stop() l'allibera.
 *   Si l'usuari surt mentre es demana el permís, la càmera s'apaga en arribar.
 * - capture() fa la foto de la part visible del marc 3:4 (vegeu lib/camera-frame), a la
 *   resolució del vídeo, perquè la guia encaixada coincideixi amb la imatge enviada.
 * - La llanterna només s'ofereix si el navegador la permet (Chrome Android).
 *
 * Les fotos només viuen en memòria: no es desa res.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CAMERA_ENDED_MESSAGE,
  CAMERA_UNSUPPORTED_MESSAGE,
  CAPTURE_ASPECT,
  canUseCameraStream,
  coverCrop,
  describeCameraError,
} from '../lib/camera-frame'

export type CameraStatus = 'idle' | 'starting' | 'live' | 'error'

/** Resolució alta però raonable: prou detall per a la moneda i el text del flanc. */
const PHOTO_CONSTRAINTS: MediaStreamConstraints = {
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 2560 },
    height: { ideal: 1920 },
  },
  audio: false,
}

const JPEG_QUALITY = 0.92

type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean }

export interface CameraStream {
  status: CameraStatus
  error: string | null
  /** Callback ref per al <video> del visor. */
  videoRef: (element: HTMLVideoElement | null) => void
  start: () => Promise<void>
  stop: () => void
  /** Foto JPEG de la part visible del marc. Rebutja si la càmera no està en directe. */
  capture: (fileName: string) => Promise<File>
  /**
   * Còpia petita (width × height) de la part visible del marc, per analitzar-la en directe.
   * Null si la càmera encara no dona imatge. No surt del dispositiu.
   */
  sampleFrame: (width: number, height: number) => ImageData | null
  torchAvailable: boolean
  torchOn: boolean
  setTorch: (on: boolean) => Promise<void>
}

function stopTracks(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop())
}

export function useCameraStream(): CameraStream {
  const videoElementRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  /** Cada start/stop obre una sessió nova; una resposta d'una sessió antiga es descarta. */
  const sessionRef = useRef(0)

  const [status, setStatus] = useState<CameraStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [torchAvailable, setTorchAvailable] = useState(false)
  const [torchOn, setTorchOn] = useState(false)

  const videoRef = useCallback((element: HTMLVideoElement | null) => {
    videoElementRef.current = element
    if (element && element.srcObject !== streamRef.current) element.srcObject = streamRef.current
  }, [])

  const release = useCallback(() => {
    sessionRef.current += 1
    stopTracks(streamRef.current)
    streamRef.current = null
    if (videoElementRef.current) videoElementRef.current.srcObject = null
  }, [])

  const stop = useCallback(() => {
    release()
    setStatus('idle')
    setError(null)
    setTorchAvailable(false)
    setTorchOn(false)
  }, [release])

  const start = useCallback(async () => {
    release()
    const session = sessionRef.current
    if (!canUseCameraStream()) {
      setStatus('error')
      setError(CAMERA_UNSUPPORTED_MESSAGE)
      return
    }
    setStatus('starting')
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia(PHOTO_CONSTRAINTS)
      if (session !== sessionRef.current) {
        // S'ha tancat el visor mentre s'obria la càmera.
        stopTracks(stream)
        return
      }
      streamRef.current = stream
      const [track] = stream.getVideoTracks()
      track?.addEventListener('ended', () => {
        if (session !== sessionRef.current) return
        setStatus('error')
        setError(CAMERA_ENDED_MESSAGE)
      })
      const capabilities = track?.getCapabilities?.() as TorchCapabilities | undefined
      setTorchAvailable(Boolean(capabilities?.torch))
      setTorchOn(false)
      const video = videoElementRef.current
      if (video) {
        video.srcObject = stream
        void video.play().catch(() => undefined)
      }
      setStatus('live')
    } catch (caught) {
      if (session !== sessionRef.current) return
      setStatus('error')
      setError(describeCameraError(caught))
    }
  }, [release])

  // En desmuntar, la càmera s'allibera sempre.
  useEffect(() => release, [release])

  const capture = useCallback(async (fileName: string) => {
    const video = videoElementRef.current
    if (!video || !streamRef.current || video.videoWidth === 0 || video.videoHeight === 0) {
      throw new Error('The camera is not ready yet.')
    }
    const crop = coverCrop(video.videoWidth, video.videoHeight, CAPTURE_ASPECT)
    const canvas = document.createElement('canvas')
    canvas.width = crop.sw
    canvas.height = crop.sh
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas 2D is not available.')
    context.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, crop.sw, crop.sh)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
    if (!blob) throw new Error('The photo could not be encoded.')
    return new File([blob], fileName, { type: 'image/jpeg' })
  }, [])

  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const sampleFrame = useCallback((width: number, height: number) => {
    const video = videoElementRef.current
    if (!video || !streamRef.current || video.videoWidth === 0 || video.videoHeight === 0) return null
    const canvas = (sampleCanvasRef.current ??= document.createElement('canvas'))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return null
    const crop = coverCrop(video.videoWidth, video.videoHeight, CAPTURE_ASPECT)
    context.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, width, height)
    return context.getImageData(0, 0, width, height)
  }, [])

  const setTorch = useCallback(async (on: boolean) => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track) return
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as unknown as MediaTrackConstraintSet] })
      setTorchOn(on)
    } catch {
      // Alguns dispositius declaren la llanterna però no la deixen encendre.
      setTorchAvailable(false)
      setTorchOn(false)
    }
  }, [])

  return { status, error, videoRef, start, stop, capture, sampleFrame, torchAvailable, torchOn, setTorch }
}
