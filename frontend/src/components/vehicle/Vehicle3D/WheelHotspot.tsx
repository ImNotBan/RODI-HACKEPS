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
}: WheelHotspotProps) {
  const material = useRef<MeshStandardMaterial>(null)
  const invalidate = useThree((s) => s.invalidate)
  const side = Math.sign(position.x) || 1
  const processing = status === 'processant' && !reducedMotion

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
      material.current.emissiveIntensity = 0.12
      invalidate()
    }
  }, [processing, invalidate])

  // Etiqueta atenuada quan la roda queda a l'altra banda del cotxe (evita que s'encavalquin).
  const label = useRef<HTMLButtonElement>(null)

  useFrame(({ clock, camera }) => {
    if (label.current) {
      const dx = camera.position.x - position.x
      const facing = Math.sign(dx) === side || Math.abs(dx) < 0.4
      label.current.style.opacity = facing ? '1' : '0.45'
      // A l'altra banda només es veu l'ID: les etiquetes no s'encavalquen sobre el cotxe.
      label.current.dataset.far = String(!facing && !selected)
      // Distància a la càmera: LabelDeclutter (Scene.tsx) deixa quieta la més propera i aparta les altres.
      label.current.dataset.dist = String(camera.position.distanceTo(position))
    }
    if (!material.current) return
    if (flashStart.current !== null) {
      const t = (performance.now() - flashStart.current) / FLASH_MS
      if (t < 1) {
        material.current.emissiveIntensity = 0.12 + 1.6 * (1 - t) * (1 - t)
        invalidate()
        return
      }
      flashStart.current = null
      material.current.emissiveIntensity = 0.12
      invalidate()
      return
    }
    if (!processing) return
    material.current.emissiveIntensity = 0.1 + 0.35 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 4))
    invalidate()
  })

  const select = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect?.(id)
  }
  const color = colors.status[status]

  return (
    <group position={position}>
      <mesh geometry={geometry}>
        <meshStandardMaterial
          ref={material}
          color="#20252d"
          emissive={color}
          emissiveIntensity={0.12}
          roughness={0.7}
          metalness={0.05}
        />
      </mesh>

      {/* El semàfor és un filet: la goma manté el seu material neutre. */}
      <mesh position={[side * WHEEL_OUTER_OFFSET, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[WHEEL_RADIUS * 0.85, 0.012, 8, 48]} />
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
          <torusGeometry args={[WHEEL_RADIUS + 0.07, 0.022, 12, 48]} />
          <meshBasicMaterial color={colors.rodi} toneMapped={false} />
        </mesh>
      )}

      {showLabel && (
        <Html position={[side * 0.75, 0.42, 0]} center zIndexRange={[15, 0]} portal={portal}>
          <button
            ref={label}
            type="button"
            data-wheel-label
            onClick={() => onSelect?.(id)}
            aria-label={`${WHEEL_POSITIONS[id].label}: ${STATUS_LABEL[status]}`}
            aria-pressed={selected}
            /* Zona de toc real de 44 px, també per a les rodes de l’altra banda. */
            className={`group pointer-events-auto relative flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border py-0.5 pr-0.5 pl-2 shadow-card backdrop-blur-sm transition-opacity duration-200 select-none data-[far=true]:px-2 data-[far=true]:py-1 ${
              selected ? 'border-rodi/60 bg-bg/85' : 'border-line-2/80 bg-bg/70'
            }`}
          >
            <span className={`font-mono text-[11px] font-bold ${selected ? 'text-rodi' : 'text-fg'}`}>{id}</span>
            <span className="group-data-[far=true]:hidden">
              <StatusBadge status={status} size="sm" />
            </span>
          </button>
        </Html>
      )}
    </group>
  )
}
