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
 * Zones de l'atles de color del GLB (colormap.png): cada peça té la U fixa d'una columna de
 * color (i la V en fa el degradat). Serveix per donar a cada peça el seu material sense tocar
 * el model. Mesurat amb el model actual; si es canvia el model, cal revisar-ho.
 */
export const ATLAS = {
  /** Carrosseria */
  glassU: 0.094, // vidres
  headlightU: 0.219, // fars davanters
  darkU: 0.344, // negre: passos de roda i baixos; amb V alta, pilots posteriors
  tailVMin: 0.85,
  lowerU: 0.469, // gris: portes, paraxocs i faldons (es pinten com la carrosseria)
  paintU: 0.844, // color de la pintura; amb V alta, matrícules (blanc)
  plateVMin: 0.5,
  /** Rodes */
  rimU: 0.719, // llanta (cara exterior)
} as const

/** Angle a partir del qual una aresta es manté viva en suavitzar les normals (radians). */
export const CREASE_ANGLE = 0.85
