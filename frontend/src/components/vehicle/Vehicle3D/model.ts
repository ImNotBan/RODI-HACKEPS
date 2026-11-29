import type { WheelId } from '../../../lib/wheel-positions'

/**
 * Dades fixes del cotxe 3D: «Car Concept» de Khronos (CC-BY 4.0, vegeu public/models/car.LICENSE.txt),
 * optimitzat a public/models/car.glb. Eixos: Y amunt, davant a +Z, esquerra del cotxe a +X.
 * Origen a terra, centrat. CarModel normalitza el model a CAR_LENGTH unitats de llarg.
 */

export const MODEL_URL = '/models/car.glb'

/** Llargada del cotxe a l'escena (≈ 4,36 m reals a escala 0,6). */
export const CAR_LENGTH = 2.6

/** Escala real → escena del model (4,357 m de llarg). */
const S = CAR_LENGTH / 4.357

/** Radi i amplada del pneumàtic a l'escena (malles Tireside/Tiretread: radi 0,384 m, amplada 0,28 m). */
export const WHEEL_RADIUS = 0.384 * S
export const WHEEL_WIDTH = 0.28 * S
/** Distància del centre de la roda a la cara exterior. */
export const WHEEL_OUTER_OFFSET = WHEEL_WIDTH / 2 + 0.004

/** Nodes de roda del GLB → IDs de l'app (davant a +Z, esquerra a +X). */
export const WHEEL_NODES: Record<WheelId, string> = {
  DE: 'WheelFrontL',
  DD: 'WheelFrontR',
  PE: 'WheelRearL',
  PD: 'WheelRearR',
}

/** Càmera de vista general: 3/4 davant-esquerra, una mica elevada (configurador). */
export const OVERVIEW_POSITION: [number, number, number] = [2.9, 1.25, 4.5]
export const OVERVIEW_TARGET: [number, number, number] = [0, 0.32, 0]
