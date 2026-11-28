/**
 * ESTATS VISUALS DE PREVISUALITZACIÓ · NO SÓN DADES.
 *
 * Només serveixen per veure els components durant el disseny. No contenen cap mesura,
 * matrícula ni resultat: tots els valors es mostren com «—».
 * TODO(Laia): substituir cada ús pels selectors (store/selectors.ts) i esborrar aquest fitxer.
 */
import type { VisualStatus } from '../components/ui/status'
import type { DamageMarkerVisual } from '../components/vehicle/types'
import type { TreadZoneId, TreadZoneVisual } from '../components/results/TreadZones'
import type { SidewallFieldVisual } from '../components/results/TireDetailPanel'
import type { WheelId } from '../lib/wheel-positions'

/** Totes les rodes pendents (estat inicial). */
export const ALL_PENDING: Record<WheelId, VisualStatus> = {
  DE: 'pendent',
  DD: 'pendent',
  PE: 'pendent',
  PD: 'pendent',
}

/** Un estat diferent per roda, només per revisar com es veu cada color del semàfor. */
export const SEMAPHORE_SHOWCASE: Record<WheelId, VisualStatus> = {
  DE: 'correcte',
  DD: 'planificar',
  PE: 'canviar',
  PD: 'critic',
}

export const zonesWith = (status: VisualStatus): Record<TreadZoneId, TreadZoneVisual> => ({
  interior: { status },
  centre: { status },
  exterior: { status },
})

/**
 * Etiquetes del flanc tal com apareixen al wireframe de la guia (pestanya C).
 * TODO(contracte): els camps definitius de FR-01/FR-02 els fixa backend al contracte HTTP (docs/api.md).
 */
export const SIDEWALL_LABELS: readonly SidewallFieldVisual[] = [
  'Amplada',
  'Perfil',
  'Construcció',
  'Llanta',
  'Índex de càrrega',
  'Índex de velocitat',
  'DOT',
  'Antiguitat',
].map((label) => ({ label }))

/**
 * Marcadors només per comprovar que es poden tocar. Posició i número, res més:
 * cap zona, tipus ni foto. TODO(Laia): danys reals des de l'estat.
 */
export const PREVIEW_MARKERS: readonly DamageMarkerVisual[] = [
  { id: 'preview-1', number: 1, x: 0.5, y: 0.07 },
  { id: 'preview-2', number: 2, x: 0.8, y: 0.6 },
  { id: 'preview-3', number: 3, x: 0.25, y: 0.42 },
]
