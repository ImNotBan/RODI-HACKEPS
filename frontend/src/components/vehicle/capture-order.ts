import type { WheelId } from '../../lib/wheel-positions'

/**
 * Ordre de captura: DE → PE → PD → DD (fa la volta al cotxe sense passes de més).
 * Propietari: Edmon. És l'ordre que fa servir el flux (pneumàtics i captura).
 */
export const CAPTURE_ORDER: readonly WheelId[] = ['DE', 'PE', 'PD', 'DD']
