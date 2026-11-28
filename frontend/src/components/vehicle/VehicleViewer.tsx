import { Box, Square } from 'lucide-react'
import { Component, Suspense, lazy, useCallback, useState, type ReactNode } from 'react'
import { Vehicle2D } from './Vehicle2D'
import type { VehicleViewerProps, ViewerMode } from './types'

export type { VehicleViewerProps, DamageMarkerVisual, ViewerMode } from './types'

// El 3D (three + R3F + Drei + model) es carrega a part: el 2D no l'espera.
const Scene3D = lazy(() => import('./Vehicle3D/Scene'))

let webglSupport: boolean | null = null
function hasWebGL(): boolean {
  if (webglSupport !== null) return webglSupport
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    webglSupport = Boolean(gl)
    // Allibera el context de prova abans que el visor en creï el seu
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    webglSupport = false
  }
  return webglSupport
}

/** Captura un error carregant el model o creant l'escena i passa al 2D. */
class SceneBoundary extends Component<{ fallback: ReactNode; onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.warn('[VehicleViewer] 3D no disponible, es mostra el 2D:', error)
    this.props.onError()
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/**
 * Únic visor que coneixen les pàgines. Tria el 3D i torna al 2D si:
 * - el navegador no té WebGL;
 * - hi ha un error carregant el model o creant l'escena (ErrorBoundary);
 * - es perd el context WebGL o el rendiment cau de manera sostinguda;
 * - l'usuari tria la vista 2D.
 *
 * Mode controlat: si es passa `viewMode`, mana ui.store (setViewMode / toggleViewMode,
 * TODO(Laia)). Si no, el visor guarda la vista ell mateix (prototip).
 */
export function VehicleViewer({ viewMode, onViewModeChange, onToggleViewMode, ...props }: VehicleViewerProps) {
  const [localMode, setLocalMode] = useState<ViewerMode>('3d')
  const [failed, setFailed] = useState(false)
  const webgl = hasWebGL()
  const mode = viewMode ?? localMode
  const show3d = webgl && !failed && mode === '3d'

  const fallBack = useCallback(() => {
    setFailed(true)
    if (viewMode === undefined) setLocalMode('2d')
    onViewModeChange?.('2d')
  }, [viewMode, onViewModeChange])

  const toggle = () => {
    setFailed(false)
    if (onToggleViewMode) onToggleViewMode()
    else if (viewMode !== undefined) onViewModeChange?.(show3d ? '2d' : '3d') // controlat sense toggle
    else setLocalMode(show3d ? '2d' : '3d')
  }

  const view2d = <Vehicle2D {...props} />

  return (
    <div className="relative h-full w-full overflow-hidden">
      {show3d ? (
        <SceneBoundary fallback={view2d} onError={fallBack}>
          <Suspense fallback={view2d}>
            <Scene3D {...props} onFailure={fallBack} />
          </Suspense>
        </SceneBoundary>
      ) : (
        view2d
      )}

      {webgl && (
        <button
          type="button"
          onClick={toggle}
          aria-label={show3d ? 'Canviar a la vista simple 2D' : 'Canviar a la vista 3D'}
          className="absolute right-1 bottom-1 z-10 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line-2 bg-surface/90 px-3 text-xs font-semibold text-fg-2 backdrop-blur hover:text-fg"
        >
          {show3d ? <Square className="size-3.5" aria-hidden /> : <Box className="size-3.5" aria-hidden />}
          {show3d ? '2D' : '3D'}
        </button>
      )}
    </div>
  )
}
