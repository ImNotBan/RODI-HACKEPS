/**
 * Límits de mida que aplica el backend (backend/app/main.py · docs/api.md), comprovats abans
 * d'enviar perquè el recepcionista no esperi una pujada llarga que acabarà en 413.
 * El backend compta en bytes decimals (15 MB = 15 000 000).
 */

/** Una foto del flanc o del dibuix (SIDEWALL_IMAGE_TOO_LARGE / TREAD_IMAGE_TOO_LARGE). */
export const IMAGE_MAX_BYTES = 15_000_000
/** El vídeo de la volta de 360° (DAMAGE_VIDEO_TOO_LARGE). */
export const DAMAGE_VIDEO_MAX_BYTES = 250_000_000

const MB = new Intl.NumberFormat('ca', { maximumFractionDigits: 1 })
/** Arrodonit amunt a una dècima, perquè un fitxer just per sobre del límit no surti «15 MB». */
const megabytes = (bytes: number) => MB.format(Math.ceil(bytes / 100_000) / 10)

/** Missatge si el fitxer supera el límit, o null si es pot enviar. */
export function uploadSizeError(file: Blob, maxBytes: number, kind: 'foto' | 'vídeo'): string | null {
  if (file.size <= maxBytes) return null
  const advice =
    kind === 'foto'
      ? 'Fes-ne una altra amb la càmera de l\'app o tria una imatge més petita.'
      : 'Grava una volta més curta o amb menys resolució (1080p és suficient).'
  return `${kind === 'foto' ? 'La foto' : 'El vídeo'} fa ${megabytes(file.size)} MB i el màxim és ${megabytes(maxBytes)} MB. ${advice}`
}
