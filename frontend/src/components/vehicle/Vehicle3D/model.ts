import type { WheelId } from '../../../lib/wheel-positions'

/**
 * Dades fixes del model public/models/car.glb (Kenney Car Kit 3.1 · sedan, CC0).
 * Eixos del GLB: Y amunt, davant a +Z, esquerra del cotxe a +X. Origen a terra, centrat.
 * Si es canvia el model, cal revisar aquest fitxer.
 */
export const CAR_URL = `${import.meta.env.BASE_URL}models/car.glb`

export const BODY_NODE = 'body'

export const WHEEL_NODES: Record<WheelId, string> = {
  DE: 'wheel-front-left',
  DD: 'wheel-front-right',
  PE: 'wheel-back-left',
  PD: 'wheel-back-right',
}

/** Radi de la roda i distància del centre a la cara exterior (unitats del GLB). */
export const WHEEL_RADIUS = 0.3
export const WHEEL_OUTER_OFFSET = 0.3

/** Càmera de vista general: davant-esquerra, des de dalt. */
export const OVERVIEW_POSITION: [number, number, number] = [3.6, 2.0, 4.4]
export const OVERVIEW_TARGET: [number, number, number] = [0, 0.45, 0]

/**
 * Zones de l'atles de color del GLB (colormap.png): cada peça del cos té la U fixa d'una
 * columna de color. Serveix per separar vidres i fars de la carrosseria sense tocar el model.
 * Mesurat amb el model actual; si es canvia el model, cal revisar-ho.
 */
export const ATLAS_GLASS_U = 0.094 // vidres (blau clar a l'atles)
export const ATLAS_HEADLIGHT_U = 0.219 // fars davanters
export const ATLAS_TAILLIGHT = { u: 0.344, vMin: 0.85 } // pilots posteriors
