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
      className="no-print grid size-11 shrink-0 place-items-center rounded-full text-fg-2 transition-colors duration-200 hover:bg-surface-2 hover:text-fg"
    >
      {theme === 'dark' ? <Sun className="size-[18px]" aria-hidden /> : <Moon className="size-[18px]" aria-hidden />}
    </button>
  )
}
