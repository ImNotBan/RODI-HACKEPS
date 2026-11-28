import { useEffect } from 'react'

/**
 * Teclat del mòbil obert: alçada que tapa a baix (px), publicada com a `--kb` a <html>.
 * La barra d'accions d'AppShell hi suma aquest valor perquè el botó principal no quedi tapat,
 * i el camp actiu es desplaça al centre de la zona visible.
 *
 * A Android, `interactive-widget=resizes-content` (index.html) ja redueix el viewport i `--kb`
 * queda a 0; a iOS el viewport visual s'encongeix però el de disseny no, i cal aquest càlcul.
 */
export function useKeyboardInset(): void {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    const update = () => {
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
      // Per sota de 80 px són barres del navegador que apareixen i desapareixen, no el teclat.
      root.style.setProperty('--kb', `${inset > 80 ? inset : 0}px`)
    }
    const onFocus = (event: FocusEvent) => {
      const el = event.target as HTMLElement | null
      if (!el?.matches?.('input, textarea, select')) return
      // Quan el teclat ja ha acabat d'obrir-se, el camp es posa al mig de la zona visible.
      window.setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 320)
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    document.addEventListener('focusin', onFocus)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      document.removeEventListener('focusin', onFocus)
      root.style.removeProperty('--kb')
    }
  }, [])
}
