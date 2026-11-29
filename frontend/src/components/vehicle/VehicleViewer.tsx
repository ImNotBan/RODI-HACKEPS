import { Box, Square } from 'lucide-react'
import { Component, Suspense, lazy, useCallback, useState, type ReactNode } from 'react'
import { Vehicle2D } from './Vehicle2D'
import type { VehicleViewerProps, ViewerMode } from './types'

export type { VehicleViewerProps, DamageMarkerVisual, ViewerMode } from './types'

// El 3D (three + R3F + Drei + model, ~1,1 MB) és un bloc a part: l'inici no l'espera.
const loadScene = () => import('./Vehicle3D/Scene')
const Scene3D = lazy(loadScene)

/**
 * Precàrrega en segon pla: quan la pàgina ja ha carregat i el navegador està lliure, es baixa
 * el bloc del 3D (i el model, que Scene precarrega). Quan s'arriba a Pneumàtics ja hi és.
 * No es fa amb «estalvi de dades» ni sense WebGL (aleshores es mostra el 2D).
 */
function prefetchScene() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (connection?.saveData || !hasWebGL()) return
  loadScene().catch(() => {
    /* Si falla, el lazy() ho tornarà a provar en muntar el visor (i SceneBoundary passa al 2D). */
  })
}
if (typeof window !== 'undefined') {
  const whenIdle = () =>
    'requestIdleCallback' in window ? window.requestIdleCallback(prefetchScene, { timeout: 4000 }) : setTimeout(prefetchScene, 1500)
  if (document.readyState === 'complete') whenIdle()
  else window.addEventListener('load', whenIdle, { once: true })
}

/** Esquelet amb la silueta del cotxe mentre arriba el bloc del 3D. */
function ViewerSkeleton() {
  return (
    <div role="status" className="absolute inset-0 grid place-items-center">
      <div className="flex w-[min(68%,300px)] flex-col items-center gap-5">
        <div aria-hidden className="relative aspect-[2.6/1] w-full">
          <span className="absolute inset-x-[-12%] bottom-[-16%] h-[34%] rounded-[50%] border border-line-2/70" />
          <span className="skeleton absolute inset-x-[22%] top-0 h-[42%] !rounded-t-[28px] !rounded-b-none opacity-70" />
          <span className="skeleton absolute inset-x-0 top-[36%] h-[40%] !rounded-[14px]" />
          <span className="skeleton absolute bottom-0 left-[13%] aspect-square h-[36%] !rounded-full ring-4 ring-bg" />
          <span className="skeleton absolute right-[13%] bottom-0 aspect-square h-[36%] !rounded-full ring-4 ring-bg" />
        </div>
        <span className="text-xs text-muted">Carregant el visor 3D…</span>
      </div>
    </div>
  )
}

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
 * Mode controlat: si es passa `viewMode`, mana ui.store (setViewMode / toggleViewMode), com fan
 * les pàgines. Si no, el visor guarda la vista ell mateix.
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
          <Suspense fallback={<ViewerSkeleton />}>
            <Scene3D {...props} onFailure={fallBack} />
          </Suspense>
        </SceneBoundary>
      ) : (
        view2d
      )}

      {webgl && !props.ambient && (
        <button
          type="button"
          onClick={toggle}
          aria-label={show3d ? 'Canviar a la vista simple 2D' : 'Canviar a la vista 3D'}
          /* A dalt a la dreta: no és una acció important, no ha d'estar a la zona del polze. */
          className="pressable absolute top-2 right-2 z-10 inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted hover:text-fg"
        >
          {show3d ? <Square className="size-4" aria-hidden /> : <Box className="size-4" aria-hidden />}
          {show3d ? 'Vista 2D' : 'Vista 3D'}
        </button>
      )}
    </div>
  )
}
