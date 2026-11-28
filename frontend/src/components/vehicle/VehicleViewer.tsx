import { Vehicle2D } from './Vehicle2D'
import type { VehicleViewerProps } from './types'

export type { VehicleViewerProps, DamageMarkerVisual, ViewerMode } from './types'

/**
 * Únic visor que coneixen les pàgines. Per ara només hi ha la vista 2D.
 *
 * TODO(Edmon): afegir Vehicle3D (R3F + Drei) amb les MATEIXES props i triar-lo segons
 * `viewMode`; si el 3D falla (sense WebGL, ErrorBoundary, PerformanceMonitor) cridar
 * `onViewModeChange('2d')`. Vehicle2D queda com a alternativa.
 * La Laia connecta les props a ui.store (vegeu la taula de types.ts).
 */
export function VehicleViewer({ viewMode: _viewMode, onViewModeChange: _onViewModeChange, onToggleViewMode: _onToggleViewMode, ...props }: VehicleViewerProps) {
  return <Vehicle2D {...props} />
}
