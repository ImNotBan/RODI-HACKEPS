/**
 * Estat d'interfície compartit entre l'escena 3D/2D i els panells DOM.
 * Escriu la Laia; llegeix l'Edmon (VehicleViewer, panells de resultats).
 *
 * ─── PROPOSTA D'ACCIONS, PENDENT DE VALIDACIÓ DE L'EDMON ───────────────────
 *  selectWheel(id)     selecciona una roda, desselecciona el dany i obre el panell 'wheel'
 *  selectDamage(id)    selecciona un dany, desselecciona la roda i obre el panell 'damage'
 *  closePanel()        tanca el panell i esborra la selecció
 *  setViewMode(mode)   '3d' | '2d'. El VehicleViewer pot cridar setViewMode('2d') si falla WebGL
 *  toggleViewMode()    canvia entre 3D i 2D (botó de l'usuari)
 * ────────────────────────────────────────────────────────────────────────────
 *
 *  setTheme(theme)     'dark' | 'light' per a tota la interfície; toggleTheme() alterna
 *
 * Persistència: només viewMode i theme (preferències de l'usuari, no són dades privades).
 * La selecció i el panell obert no es guarden.
 */

import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { WheelId } from '../lib/wheel-positions'

export type ViewMode = '3d' | '2d'
/** Tema de tota la interfície. El fosc és el de disseny i el de per defecte. */
export type Theme = 'dark' | 'light'
export type PanelId = 'wheel' | 'damage'

interface UiData {
  selectedWheelId: WheelId | null
  /** DamageResult.id del contracte */
  selectedDamageId: string | null
  openPanel: PanelId | null
  viewMode: ViewMode
  theme: Theme
}

interface UiActions {
  selectWheel: (id: WheelId) => void
  selectDamage: (id: string) => void
  closePanel: () => void
  setViewMode: (mode: ViewMode) => void
  toggleViewMode: () => void
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
}

export type UiState = UiData & UiActions

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      selectedWheelId: null,
      selectedDamageId: null,
      openPanel: null,
      viewMode: '3d',
      theme: 'dark',

      selectWheel: (id) => set({ selectedWheelId: id, selectedDamageId: null, openPanel: 'wheel' }),
      selectDamage: (id) => set({ selectedDamageId: id, selectedWheelId: null, openPanel: 'damage' }),
      closePanel: () => set({ openPanel: null, selectedWheelId: null, selectedDamageId: null }),
      setViewMode: (mode) => set({ viewMode: mode }),
      toggleViewMode: () => set((state) => ({ viewMode: state.viewMode === '3d' ? '2d' : '3d' })),
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
    }),
    {
      name: 'rodi-ui',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ viewMode, theme }) => ({ viewMode, theme }),
    },
  ),
)
