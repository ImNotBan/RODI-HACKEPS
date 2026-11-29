import { STATUS_COLOR, type VisualStatus } from '../../ui/status'

/**
 * Three.js no entén `var(--color-…)`: resolem els tokens de styles/index.css a «rgb(…)»
 * una sola vegada, perquè el 3D i el 2D facin servir exactament els mateixos colors.
 */
export interface SceneColors {
  status: Record<VisualStatus, string>
  rodi: string
  body: string
  /** Vidres: més foscos que la carrosseria. */
  glass: string
  lamp: string
  tail: string
  trim: string
  plate: string
  tire: string
  rim: string
  edge: string
  floor: string
  /** Fons de l'app: la boira hi esvaeix el terra. */
  bg: string
}

let cache: SceneColors | null = null
/** Tema amb què s'ha omplert la memòria: en canviar de tema, els tokens canvien (styles/theme-light.css). */
let cacheTheme: string | undefined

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
  const theme = document.documentElement.dataset.theme
  if (cache && cacheTheme === theme) return cache
  cacheTheme = theme
  cache = {
    status: Object.fromEntries(
      (Object.keys(STATUS_COLOR) as VisualStatus[]).map((s) => [s, resolve(STATUS_COLOR[s])]),
    ) as Record<VisualStatus, string>,
    rodi: resolve('var(--color-rodi)'),
    // Grafit metal·litzat, vidres fumats, goma i llanta: colors propis de l'escena.
    body: resolve('var(--color-car-paint)'),
    glass: resolve('var(--color-car-glass)'),
    lamp: resolve('var(--color-car-lamp)'),
    tail: resolve('var(--color-car-tail)'),
    trim: resolve('var(--color-car-trim)'),
    plate: resolve('var(--color-car-plate)'),
    tire: resolve('var(--color-car-tire)'),
    rim: resolve('var(--color-car-rim)'),
    edge: resolve('var(--color-muted)'),
    floor: resolve('var(--color-car-floor)'),
    bg: resolve('var(--color-bg)'),
  }
  return cache
}
