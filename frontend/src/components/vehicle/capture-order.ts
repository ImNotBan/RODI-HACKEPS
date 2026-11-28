import type { WheelId } from '../../lib/wheel-positions'

/**
 * Ordre de captura: DE → PE → PD → DD (fa la volta al cotxe sense passes de més).
 * Propietari: Edmon. Viu aquí perquè lib/wheel-positions.ts (compartit) encara el té com a
 * TODO; quan s'acordi, es pot moure allà avisant la Laia.
 */
export const CAPTURE_ORDER: readonly WheelId[] = ['DE', 'PE', 'PD', 'DD']
