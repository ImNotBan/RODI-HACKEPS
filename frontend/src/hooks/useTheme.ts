/**
 * Aplica el tema (ui.store) a tota la interfície: <html data-theme="light|dark"> i el color de
 * la barra del navegador del mòbil. La paleta clara és a styles/theme-light.css.
 *
 * index.html aplica el tema desat abans del primer pintat, perquè no hi hagi un parpelleig fosc.
 */

import { useEffect } from 'react'
import { useUiStore, type Theme } from '../store/ui.store'

/** Color de la barra del navegador (meta theme-color): el fons de cada tema. */
// Edmon: #060709 = --color-bg (el mateix negre que index.html i el manifest).
const BROWSER_BAR: Record<Theme, string> = { dark: '#060709', light: '#F3F4F6' }

export function applyTheme(theme: Theme): void {
  const root = document.documentElement
  root.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BROWSER_BAR[theme])
}

/** Munta-ho una sola vegada a l'arrel de l'app. */
export function useApplyTheme(): void {
  const theme = useUiStore((state) => state.theme)
  useEffect(() => applyTheme(theme), [theme])
}

/** Tema actual i acció per canviar-lo (per al botó de la capçalera). */
export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const theme = useUiStore((state) => state.theme)
  const toggleTheme = useUiStore((state) => state.toggleTheme)
  return { theme, toggleTheme }
}
