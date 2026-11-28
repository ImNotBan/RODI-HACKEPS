import { Html } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useRef, type RefObject } from 'react'
import type { BufferGeometry, MeshStandardMaterial, Vector3 } from 'three'
import { StatusBadge } from '../../ui/StatusBadge'
import { STATUS_LABEL, type VisualStatus } from '../../ui/status'
import { WHEEL_POSITIONS, type WheelId } from '../../../lib/wheel-positions'
import type { SceneColors } from './colors'
import { WHEEL_OUTER_OFFSET, WHEEL_RADIUS } from './model'

const FLASH_MS = 300
/** Tint de l'estat sobre la goma: prou per llegir-lo, sense que la roda sembli un neó. */
const GLOW = 0.04
/** Roda seleccionada: la goma s'il·lumina amb el color del seu estat. */
const GLOW_SELECTED = 0.32

interface WheelHotspotProps {
  id: WheelId
  geometry: BufferGeometry
  position: Vector3
  status: VisualStatus
  selected: boolean
  showLabel: boolean
  colors: SceneColors
  reducedMotion: boolean
  onSelect?: (id: WheelId) => void
  portal: RefObject<HTMLElement>
  /** Índexs dels grups de material de la geometria (vegeu splitByAtlas a CarModel). */
  tireGroup: number
  rimGroup: number
  brakeGroup: number
}

/**
 * Roda tocable: la malla de la roda pintada amb el color del seu estat, una zona de toc
 * invisible més gran i, si està seleccionada, un anell groc Rodi (l'únic groc del 3D).
 * L'etiqueta HTML (ID + estat amb text i icona) també és un botó: accessible amb teclat.
 */
export function WheelHotspot({
  id,
  geometry,
  position,
  status,
  selected,
  showLabel,
  colors,
  reducedMotion,
  onSelect,
  portal,
  tireGroup,
  rimGroup,
  brakeGroup,
}: WheelHotspotProps) {
  const material = useRef<MeshStandardMaterial>(null)
  const invalidate = useThree((s) => s.invalidate)
  const side = Math.sign(position.x) || 1
  const processing = status === 'processant' && !reducedMotion
  const base = selected ? GLOW_SELECTED : GLOW

  // Flaix: quan la roda passa de «processant» al seu estat final, s'il·lumina 300 ms amb el seu color.
  const prevStatus = useRef(status)
  const flashStart = useRef<number | null>(null)
  useEffect(() => {
    const prev = prevStatus.current
    prevStatus.current = status
    if (prev === 'processant' && status !== 'processant' && status !== 'pendent' && !reducedMotion) {
      flashStart.current = performance.now()
      invalidate()
    }
  }, [status, reducedMotion, invalidate])

  // Pulsació suau mentre es processa: només aleshores es redibuixa contínuament.
  useEffect(() => {
    if (processing) invalidate()
    else if (material.current) {
      material.current.emissiveIntensity = base
      invalidate()
    }
  }, [processing, base, invalidate])

  // Etiqueta atenuada quan la roda queda a l'altra banda del cotxe (evita que s'encavalquin).
  const label = useRef<HTMLButtonElement>(null)

  useFrame(({ clock, camera }) => {
    if (label.current) {
      const dx = camera.position.x - position.x
      const facing = Math.sign(dx) === side || Math.abs(dx) < 0.4
      // Les rodes de l'altra banda no mostren etiqueta (no s'encavalquen sobre el cotxe); es poden
      // tocar igualment i l'etiqueta reapareix amb el focus del teclat o si queda seleccionada.
      label.current.dataset.far = String(!facing && !selected)
      // Distància a la càmera: LabelDeclutter (Scene.tsx) deixa quieta la més propera i aparta les altres.
      label.current.dataset.dist = String(camera.position.distanceTo(position))
    }
    if (!material.current) return
    if (flashStart.current !== null) {
      const t = (performance.now() - flashStart.current) / FLASH_MS
      if (t < 1) {
        material.current.emissiveIntensity = base + 1.6 * (1 - t) * (1 - t)
        invalidate()
        return
      }
      flashStart.current = null
      material.current.emissiveIntensity = base
      invalidate()
      return
    }
    if (!processing) return
    material.current.emissiveIntensity = base + 0.3 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 4))
    invalidate()
  })

  const select = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect?.(id)
  }
  const color = colors.status[status]

  return (
    <group position={position}>
      {/* Goma mat amb un tint del color de l'estat i llanta metàl·lica */}
      <mesh geometry={geometry}>
        <meshStandardMaterial
          ref={material}
          attach={`material-${tireGroup}`}
          color={colors.tire}
          emissive={color}
          emissiveIntensity={base}
          roughness={0.9}
          metalness={0}
        />
        <meshStandardMaterial attach={`material-${rimGroup}`} color={colors.rim} metalness={1} roughness={0.18} envMapIntensity={1.6} />
        <meshStandardMaterial attach={`material-${brakeGroup}`} color={colors.trim} metalness={0.8} roughness={0.45} />
      </mesh>

      {/* El semàfor és un filet: la goma manté el seu material neutre. */}
      <mesh position={[side * WHEEL_OUTER_OFFSET, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[WHEEL_RADIUS * 0.9, 0.009, 8, 64]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>

      {/* Zona de toc ampliada i invisible (no es dibuixa, però rep el toc) */}
      <mesh
        position={[side * 0.05, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        onClick={select}
        onPointerOver={(e) => {
          e.stopPropagation()
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          document.body.style.cursor = ''
        }}
      >
        <cylinderGeometry args={[WHEEL_RADIUS * 1.45, WHEEL_RADIUS * 1.45, 0.55, 24]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {selected && (
        <mesh position={[side * (WHEEL_OUTER_OFFSET + 0.02), 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[WHEEL_RADIUS + 0.05, 0.018, 12, 48]} />
          <meshBasicMaterial color={colors.rodi} toneMapped={false} />
        </mesh>
      )}

      {showLabel && (
        <Html position={[side * (WHEEL_OUTER_OFFSET + 0.04), WHEEL_RADIUS + 0.36, 0]} center zIndexRange={[15, 0]} portal={portal}>
          <button
            ref={label}
            type="button"
            data-wheel-label
            onClick={() => onSelect?.(id)}
            aria-label={`${WHEEL_POSITIONS[id].label}: ${STATUS_LABEL[status]}`}
            aria-pressed={selected}
            /* Zona de toc real de 44 px; la càpsula visible és més fina perquè no tapi el cotxe. */
            className="group pointer-events-auto relative grid min-h-11 min-w-11 place-items-center transition-opacity duration-200 select-none data-[far=true]:pointer-events-none data-[far=true]:opacity-0 data-[far=true]:focus-visible:opacity-100"
          >
            <span
              className={`flex h-7 items-center gap-1.5 rounded-full border pr-1 pl-2 shadow-card backdrop-blur-md ${
                selected ? 'border-rodi/70 bg-bg/90' : 'border-line-2/80 bg-bg/75'
              }`}
            >
              <span className={`font-mono text-[11px] font-bold ${selected ? 'text-rodi' : 'text-fg'}`}>{id}</span>
              <StatusBadge status={status} size="sm" />
            </span>
          </button>
        </Html>
      )}
    </group>
  )
}
