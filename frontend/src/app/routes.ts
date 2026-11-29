/**
 * PROVISIONAL · fitxer compartit. La navegació definitiva és de la Laia.
 * Noms i camins de les 7 pantalles del flux; es canvien avisant l'altra persona.
 */

export const STEPS = ['Vehicle', 'Pneumàtics', '360°', 'Revisió', 'Informe'] as const

export type RouteKey = 'start' | 'vehicle' | 'tires' | 'capture' | 'exterior' | 'review' | 'report'

export interface RouteDef {
  key: RouteKey
  path: string
  title: string
  /** Índex a STEPS; -1 a la pantalla d'inici. */
  step: number
}

/** Ordre del flux. */
export const FLOW: readonly RouteDef[] = [
  { key: 'start', path: '/', title: 'Inici', step: -1 },
  { key: 'vehicle', path: '/vehicle', title: 'Dades del vehicle', step: 0 },
  { key: 'tires', path: '/pneumatics', title: 'Pneumàtics', step: 1 },
  { key: 'capture', path: '/escaneig', title: 'Escaneig i anàlisi', step: 1 },
  { key: 'exterior', path: '/carrosseria', title: 'Carrosseria 360°', step: 2 },
  { key: 'review', path: '/revisio', title: 'Revisió global', step: 3 },
  { key: 'report', path: '/informe', title: 'Informe final', step: 4 },
]

export const ROUTES = Object.fromEntries(FLOW.map((r) => [r.key, r.path])) as Record<RouteKey, string>

export const routeDef = (key: RouteKey) => FLOW.find((r) => r.key === key)!

const NEXT_SECTION: Partial<Record<RouteKey, RouteKey>> = {
  vehicle: 'tires',
  tires: 'exterior',
  capture: 'exterior',
  exterior: 'review',
  review: 'report',
}

/** Destí del salt de secció. Les pantalles de pneumàtics comparteixen el mateix destí. */
export const nextSectionRoute = (key: RouteKey): RouteDef | undefined => {
  const next = NEXT_SECTION[key]
  return next ? routeDef(next) : undefined
}

export const prevRoute = (key: RouteKey): RouteDef | undefined => {
  // Edmon: la carrosseria torna a Pneumàtics, no a l'escaneig d'una roda concreta.
  if (key === 'exterior') return routeDef('tires')
  const i = FLOW.findIndex((r) => r.key === key)
  return i > 0 ? FLOW[i - 1] : undefined
}
