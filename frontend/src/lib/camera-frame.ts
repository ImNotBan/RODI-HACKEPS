/**
 * Geometria i errors de la càmera dins de l'app (visor amb guia).
 *
 * El visor mostra el vídeo amb object-cover dins d'un marc 3:4. La foto ha de ser
 * exactament la part visible del marc, perquè la guia que l'usuari ha encaixat
 * coincideixi amb la imatge que s'envia a l'anàlisi.
 */

/** Proporció del marc del visor i de la foto (amplada / alçada): vertical 3:4. */
export const CAPTURE_ASPECT = 3 / 4

export interface CropRect {
  sx: number
  sy: number
  sw: number
  sh: number
}

/**
 * Retall centrat d'una imatge de mida source que omple un marc de proporció aspect,
 * igual que fa object-cover. Retorna píxels enters dins de la imatge.
 */
export function coverCrop(sourceWidth: number, sourceHeight: number, aspect: number = CAPTURE_ASPECT): CropRect {
  if (!(sourceWidth > 0) || !(sourceHeight > 0) || !(aspect > 0)) {
    throw new RangeError('coverCrop needs positive dimensions and aspect ratio.')
  }
  const sourceAspect = sourceWidth / sourceHeight
  if (sourceAspect > aspect) {
    // Imatge més ampla que el marc: es retallen els costats.
    const sw = Math.round(sourceHeight * aspect)
    return { sx: Math.floor((sourceWidth - sw) / 2), sy: 0, sw, sh: sourceHeight }
  }
  // Imatge més alta que el marc: es retallen dalt i baix.
  const sh = Math.round(sourceWidth / aspect)
  return { sx: 0, sy: Math.floor((sourceHeight - sh) / 2), sw: sourceWidth, sh }
}

/** El rectangle més gran de proporció aspect que cap dins d'un espai de mida width × height. */
export function fitFrame(width: number, height: number, aspect: number = CAPTURE_ASPECT): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 }
  const frameWidth = Math.min(width, height * aspect)
  return { width: Math.floor(frameWidth), height: Math.floor(frameWidth / aspect) }
}

/** getUserMedia disponible: cal un context segur (HTTPS o localhost). */
export function canUseCameraStream(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  )
}

export const CAMERA_UNSUPPORTED_MESSAGE =
  "La càmera amb guia necessita una connexió segura (HTTPS). Obre l'app amb https:// o fes servir la càmera del mòbil."

export const CAMERA_ENDED_MESSAGE = "La càmera s'ha aturat. Torna-la a obrir."

/** Missatge per al recepcionista a partir de l'error de getUserMedia. */
export function describeCameraError(error: unknown): string {
  const name = typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return "No s'ha donat permís per fer servir la càmera. Pots fer servir la càmera del mòbil o la galeria."
    case 'NotFoundError':
    case 'OverconstrainedError':
      return "No s'ha trobat cap càmera disponible. Pots triar una foto de la galeria."
    case 'NotReadableError':
      return 'Una altra aplicació està fent servir la càmera. Tanca-la i torna-ho a provar.'
    default:
      return "No s'ha pogut obrir la càmera. Pots fer servir la càmera del mòbil o la galeria."
  }
}

/** Costat de la foto on queda la goma, segons com s'aguanta el mòbil. */
export type RubberSide = 'bottom' | 'left' | 'top' | 'right'

/** Ordre del botó «Girar guia»: cada toc gira un quart de volta. */
export const RUBBER_SIDES: readonly RubberSide[] = ['bottom', 'left', 'top', 'right']

export const RUBBER_SIDE_LABEL: Record<RubberSide, string> = {
  bottom: 'a baix',
  left: "a l'esquerra",
  top: 'a dalt',
  right: 'a la dreta',
}

export function nextRubberSide(side: RubberSide): RubberSide {
  return RUBBER_SIDES[(RUBBER_SIDES.indexOf(side) + 1) % RUBBER_SIDES.length]
}

/** Quarts de volta en sentit horari que porten la goma a baix de la foto. */
export function quarterTurnsToBottom(side: RubberSide): number {
  return { bottom: 0, right: 1, top: 2, left: 3 }[side]
}

/** Gir (graus, horari positiu com a SVG) que dibuixa la guia amb la goma a aquest costat. */
export function guideRotation(side: RubberSide): number {
  return { bottom: 0, right: -90, top: 180, left: 90 }[side]
}

/** Mida d'una imatge després de girar-la uns quants quarts de volta. */
export function rotatedSize(width: number, height: number, quarterTurns: number): { width: number; height: number } {
  return ((quarterTurns % 4) + 4) % 2 === 1 ? { width: height, height: width } : { width, height }
}

/**
 * Gira una foto uns quants quarts de volta en sentit horari (canvas del navegador).
 * Es fa servir perquè la goma quedi sempre a baix abans d'enviar-la a l'anàlisi.
 */
export async function rotateImageFile(file: File, quarterTurns: number): Promise<File> {
  const turns = ((quarterTurns % 4) + 4) % 4
  if (turns === 0) return file
  const bitmap = await createImageBitmap(file)
  const { width, height } = rotatedSize(bitmap.width, bitmap.height, turns)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D is not available.')
  context.translate(width / 2, height / 2)
  context.rotate((turns * Math.PI) / 2)
  context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2)
  bitmap.close?.()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
  if (!blob) throw new Error('The photo could not be encoded.')
  return new File([blob], file.name, { type: 'image/jpeg' })
}
