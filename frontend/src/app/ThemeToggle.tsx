import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../hooks/useTheme'

/** Botó de la capçalera: canvia tota la interfície entre mode fosc i mode clar. */
export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const next = theme === 'dark' ? 'clar' : 'fosc'
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Canviar a mode ${next}`}
      title={`Mode ${next}`}
      className="no-print pressable grid size-12 shrink-0 place-items-center rounded-full text-fg-2 hover:text-fg"
    >
      {theme === 'dark' ? <Sun className="size-5" aria-hidden /> : <Moon className="size-5" aria-hidden />}
    </button>
  )
}
