/**
 * API visual del visor del vehicle (contracte intern Edmon ↔ Laia, pestanya F de la guia).
 * La vista 2D i el futur 3D reben exactament aquestes props.
 *
 * Són tipus VISUALS, no de negoci: els omplen els selectors (store/selectors.ts) a partir
 * del contracte HTTP de backend (docs/api.md).
 *
 * Correspondència amb les accions de ui.store (la Laia les connecta; aquí no s'importa store/):
 *   onSelectWheel(id)       → selectWheel(id)
 *   onSelectDamage(id)      → selectDamage(id)
 *   onClose dels panells    → closePanel()
 *   onViewModeChange(mode)  → setViewMode(mode)   (p. ex. '2d' si falla WebGL)
 *   onToggleViewMode()      → toggleViewMode()    (botó «Vista simple»)
 */
import type { VisualStatus } from '../ui/status'
import type { WheelId } from '../../lib/wheel-positions'

/** Mateixos valors que ViewMode de ui.store. */
export type ViewerMode = '3d' | '2d'

export interface DamageMarkerVisual {
  id: string
  /** Número visible al marcador (1, 2, 3…). */
  number: number
  /**
   * Posició a la vista superior, en fraccions 0–1 (x: esquerra→dreta, y: davant→darrere).
   * Ve de lib/damage-zones.ts (claus del mock i text lliure de l'anàlisi real); taxonomia final pendent de Q-09.
   */
  x: number
  y: number
}

export interface VehicleViewerProps {
  /** Estat visual de cada roda, ja calculat (lib/tread-status.ts és de la Laia). */
  wheels: Record<WheelId, VisualStatus>
  damages?: readonly DamageMarkerVisual[]
  selectedWheel?: WheelId | null
  selectedDamage?: string | null
  onSelectWheel?: (id: WheelId) => void
  onSelectDamage?: (id: string) => void
  /** Mostra la guia circular de la volta de 360°. */
  showOrbit?: boolean
  /** Mostra les etiquetes DE/DD/PE/PD amb l'estat. */
  showLabels?: boolean
  /** Vista preferida (ui.store.viewMode). Mentre no hi hagi 3D, sempre es mostra el 2D. */
  viewMode?: ViewerMode
  /** El visor demana canviar de vista, p. ex. a '2d' si el 3D falla → setViewMode. */
  onViewModeChange?: (mode: ViewerMode) => void
  /** Botó «Vista simple» → toggleViewMode. */
  onToggleViewMode?: () => void
  /**
   * Portada: el cotxe gira lentament com a fons, sense controls, etiquetes ni botó 2D/3D.
   * Amb prefers-reduced-motion queda quiet. Opcional: no canvia l'ús actual del visor.
   */
  ambient?: boolean
  className?: string
}
