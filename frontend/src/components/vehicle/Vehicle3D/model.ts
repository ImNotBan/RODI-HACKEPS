import type { WheelId } from '../../../lib/wheel-positions'

/**
 * Dades fixes del cotxe 3D (sedan.ts: berlina generada per codi, sense model extern).
 * Eixos: Y amunt, davant a +Z, esquerra del cotxe a +X. Origen a terra, centrat.
 * Si es canvia la geometria, cal revisar aquest fitxer.
 */

/** Radi i amplada del pneumàtic (unitats de l'escena, escala ≈ 0,55). */
export const WHEEL_RADIUS = 0.2
export const WHEEL_WIDTH = 0.15
/** Distància del centre de la roda a la cara exterior. */
export const WHEEL_OUTER_OFFSET = WHEEL_WIDTH / 2 + 0.004

/** Centre de cada roda (coordenades del món). Eixos a Z = 0,80 (davant) i −0,78 (darrere). */
export const WHEEL_CENTERS: Record<WheelId, [number, number, number]> = {
  DE: [0.415, WHEEL_RADIUS, 0.8],
  DD: [-0.415, WHEEL_RADIUS, 0.8],
  PE: [0.415, WHEEL_RADIUS, -0.78],
  PD: [-0.415, WHEEL_RADIUS, -0.78],
}

/** Càmera de vista general: davant-esquerra, des de dalt. */
export const OVERVIEW_POSITION: [number, number, number] = [2.75, 1.3, 4.6]
export const OVERVIEW_TARGET: [number, number, number] = [0, 0.36, 0]
