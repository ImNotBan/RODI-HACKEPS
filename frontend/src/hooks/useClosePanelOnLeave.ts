/**
 * La selecció de ui.store és compartida entre pantalles. En sortir d'una pàgina es tanca el panell
 * perquè no aparegui obert a la pantalla següent (p. ex. en tornar enrere des de la capçalera).
 */

import { useEffect } from 'react'
import { useUiStore } from '../store/ui.store'

export function useClosePanelOnLeave(): void {
  const closePanel = useUiStore((state) => state.closePanel)
  useEffect(() => () => closePanel(), [closePanel])
}
