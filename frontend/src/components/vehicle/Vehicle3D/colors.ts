import { STATUS_COLOR, type VisualStatus } from '../../ui/status'

/**
 * Three.js no entén `var(--color-…)`: resolem els tokens de styles/index.css a «rgb(…)»
 * una sola vegada, perquè el 3D i el 2D facin servir exactament els mateixos colors.
 */
export interface SceneColors {
  status: Record<VisualStatus, string>
  rodi: string
  body: string
  edge: string
  floor: string
}

let cache: SceneColors | null = null

function resolve(value: string): string {
  const probe = document.createElement('span')
  probe.style.color = value
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const rgb = getComputedStyle(probe).color
  probe.remove()
  return rgb || '#7e8692'
}

export function getSceneColors(): SceneColors {
  if (cache) return cache
  cache = {
    status: Object.fromEntries(
      (Object.keys(STATUS_COLOR) as VisualStatus[]).map((s) => [s, resolve(STATUS_COLOR[s])]),
    ) as Record<VisualStatus, string>,
    rodi: resolve('var(--color-rodi)'),
    // Carrosseria: un sol material fosc i mat (estil diagnosi). Mai els colors de Kenney.
    body: resolve('var(--color-surface-3)'),
    edge: resolve('var(--color-muted)'),
    floor: resolve('var(--color-line-2)'),
  }
  return cache
}
