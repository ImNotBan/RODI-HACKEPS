/**
 * Estat d'una foto i inputs natius del navegador.
 *
 * - Càmera nativa: <input type="file" accept="image/*" capture="environment">, que obre l'app de
 *   càmera del mòbil. Funciona també per HTTP. Amb HTTPS, CapturePage fa servir abans el visor
 *   amb guia (components/capture/CameraViewfinder) i en passa la foto amb selectFile().
 * - Galeria: el mateix input sense `capture`, que obre la galeria o el selector de fitxers
 *   (també és el camí a l'ordinador).
 *
 * La foto només viu en aquest estat local: no es persisteix ni es copia a cap store.
 *
 * Ús:
 *   const photo = usePhotoCapture()
 *   <input {...photo.cameraInputProps} />
 *   <input {...photo.galleryInputProps} />
 *   <button onClick={photo.openCamera}>Fer foto</button>
 *   <button onClick={photo.openGallery}>Triar de la galeria</button>
 *   photo.selectFile(file)   // foto feta amb el visor de l'app
 *   {photo.previewUrl && <img src={photo.previewUrl} alt="" />}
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
import { IMAGE_MAX_BYTES, uploadSizeError } from '../services/upload-limits'

export interface UsePhotoCaptureOptions {
  /** Es crida amb cada foto vàlida seleccionada. */
  onSelect?: (file: File) => void
  /** Mida màxima acceptada; per defecte, la del backend (15 MB). */
  maxBytes?: number
}

type HiddenFileInputProps = InputHTMLAttributes<HTMLInputElement> & {
  ref: RefObject<HTMLInputElement | null>
}

export interface PhotoCapture {
  file: File | null
  /** Object URL per a la previsualització; es revoca automàticament. */
  previewUrl: string | null
  /** Missatge d'error si el fitxer triat no és una imatge. */
  error: string | null
  openCamera: () => void
  openGallery: () => void
  /** Accepta una foto obtinguda d'una altra manera (p. ex. el visor amb guia). */
  selectFile: (file: File) => void
  clear: () => void
  cameraInputProps: HiddenFileInputProps
  galleryInputProps: HiddenFileInputProps
}

const NOT_AN_IMAGE = 'El fitxer seleccionat no és una imatge.'

export function usePhotoCapture({ onSelect, maxBytes = IMAGE_MAX_BYTES }: UsePhotoCaptureOptions = {}): PhotoCapture {
  const cameraRef = useRef<HTMLInputElement | null>(null)
  const galleryRef = useRef<HTMLInputElement | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Es manté la darrera versió del callback sense haver de recrear onChange.
  const onSelectRef = useRef(onSelect)
  const maxBytesRef = useRef(maxBytes)
  useEffect(() => {
    onSelectRef.current = onSelect
    maxBytesRef.current = maxBytes
  }, [onSelect, maxBytes])

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const selectFile = useCallback((selected: File) => {
    if (!selected.type.startsWith('image/')) {
      setError(NOT_AN_IMAGE)
      return
    }
    // Abans d'enviar: el backend la rebutjaria igualment (413) després de pujar-la.
    const tooLarge = uploadSizeError(selected, maxBytesRef.current, 'foto')
    if (tooLarge) {
      setError(tooLarge)
      return
    }
    setError(null)
    setFile(selected)
    onSelectRef.current?.(selected)
  }, [])

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const selected = event.target.files?.[0] ?? null
      // Es buida el valor perquè tornar a triar la mateixa foto també dispari onChange.
      event.target.value = ''
      if (!selected) return // l'usuari ha cancel·lat: es conserva la foto anterior
      selectFile(selected)
    },
    [selectFile],
  )

  const openCamera = useCallback(() => cameraRef.current?.click(), [])
  const openGallery = useCallback(() => galleryRef.current?.click(), [])
  const clear = useCallback(() => {
    setFile(null)
    setError(null)
  }, [])

  return {
    file,
    previewUrl,
    error,
    openCamera,
    openGallery,
    selectFile,
    clear,
    cameraInputProps: {
      ref: cameraRef,
      type: 'file',
      accept: 'image/*',
      capture: 'environment',
      hidden: true,
      onChange: handleChange,
    },
    galleryInputProps: {
      ref: galleryRef,
      type: 'file',
      accept: 'image/*',
      hidden: true,
      onChange: handleChange,
    },
  }
}
