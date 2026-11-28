import { Html } from '@react-three/drei'
import type { RefObject } from 'react'
import type { Vector3 } from 'three'

interface DamageMarkerProps {
  id: string
  number: number
  position: Vector3
  selected: boolean
  onSelect?: (id: string) => void
  /** Capa DOM fixa on es munten tots els <Html> (vegeu Scene.tsx). */
  portal: RefObject<HTMLElement>
}

/**
 * Marcador numerat ancorat a la carrosseria, amb <Html> de Drei.
 * Mateix aspecte que al 2D. La posició ve de CarModel (vegeu TODO de vehicle-zones).
 */
export function DamageMarker({ id, number, position, selected, onSelect, portal }: DamageMarkerProps) {
  return (
    <Html position={position} center zIndexRange={[16, 0]} portal={portal}>
      <button
        type="button"
        data-damage-marker
        onClick={() => onSelect?.(id)}
        aria-label={`Dany ${number}`}
        aria-pressed={selected}
        className={`pointer-events-auto relative grid size-11 place-items-center rounded-full border-2 border-bg bg-fg font-mono text-sm font-bold text-bg shadow-lg select-none before:absolute before:-inset-2 before:rounded-full before:content-[''] ${
          selected ? 'outline-2 outline-offset-2 outline-rodi' : ''
        }`}
      >
        {number}
      </button>
    </Html>
  )
}
