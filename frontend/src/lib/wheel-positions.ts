/**
 * FITXER COMPARTIT (Laia i Edmon). Canvis mínims i sempre avisant l'altra persona.
 *
 * Identificadors de roda del frontend i la seva correspondència amb el contracte
 * (TirePosition a docs/api.md · backend/app/contracts.py).
 *
 * WHEEL_IDS només fixa un ordre estable per iterar; l'ordre de captura és
 * components/vehicle/capture-order.ts (DE → PE → PD → DD).
 */

import type { TirePosition } from '../services/api-types'

export const WHEEL_IDS = ['DE', 'DD', 'PE', 'PD'] as const

export type WheelId = (typeof WHEEL_IDS)[number]

export interface WheelPosition {
  id: WheelId
  label: string
  apiPosition: TirePosition
}

export const WHEEL_POSITIONS: Readonly<Record<WheelId, WheelPosition>> = {
  DE: { id: 'DE', label: 'Davantera esquerra', apiPosition: 'front_left' },
  DD: { id: 'DD', label: 'Davantera dreta', apiPosition: 'front_right' },
  PE: { id: 'PE', label: 'Posterior esquerra', apiPosition: 'rear_left' },
  PD: { id: 'PD', label: 'Posterior dreta', apiPosition: 'rear_right' },
}

export function wheelIdFromApiPosition(position: TirePosition): WheelId {
  const match = WHEEL_IDS.find((id) => WHEEL_POSITIONS[id].apiPosition === position)
  if (!match) throw new Error(`Unknown tire position: ${position}`)
  return match
}
