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
