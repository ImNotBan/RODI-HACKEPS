import { Html } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useRef, type RefObject } from 'react'
import { Color, Quaternion, Vector3 as V3, type Mesh, type MeshStandardMaterial, type Object3D, type Vector3 } from 'three'
import { StatusBadge } from '../../ui/StatusBadge'
import { STATUS_LABEL, type VisualStatus } from '../../ui/status'
import { WHEEL_POSITIONS, type WheelId } from '../../../lib/wheel-positions'
import type { SceneColors } from './colors'
import { WHEEL_OUTER_OFFSET, WHEEL_RADIUS, WHEEL_WIDTH } from './model'

const FLASH_MS = 300
/** Edmon: en seleccionar, la roda gira una mica i una línia d'escàner recorre el dibuix (≤ 400 ms). */
const SCAN_MS = 400
const SPIN_RAD = 0.7
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3
/** Eix de les rodes: el lateral del cotxe (X de l'escena; el model no té rotacions als pares). */
const AXLE = new V3(1, 0, 0)
const spinQ = new Quaternion()
/** Tint de l'estat sobre la goma: prou per llegir-lo, sense que la roda sembli un neó. */
const GLOW = 0.04
/** Roda seleccionada: la goma s'il·lumina amb el color del seu estat. */
const GLOW_SELECTED = 0.2

interface WheelHotspotProps {
  id: WheelId
  /** Materials de goma d'aquesta roda (del model): s'hi aplica el tint de l'estat. */
  tireMaterials: MeshStandardMaterial[]
  /** Node de la roda al model: gira una mica en seleccionar-la. */
  node?: Object3D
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
  tireMaterials,
  node,
  position,
  status,
  selected,
  showLabel,
  colors,
  reducedMotion,
  onSelect,
  portal,
}: WheelHotspotProps) {
  const invalidate = useThree((s) => s.invalidate)
  const side = Math.sign(position.x) || 1
  const processing = status === 'processant' && !reducedMotion
  const setGlow = (v: number) => tireMaterials.forEach((m) => (m.emissiveIntensity = v))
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
    else {
      setGlow(base)
      invalidate()
    }
  }, [processing, base, invalidate])

  // Etiqueta atenuada quan la roda queda a l'altra banda del cotxe (evita que s'encavalquin).
  const label = useRef<HTMLButtonElement>(null)
  const scanRing = useRef<Mesh>(null)
  const scan = useRef<{ start: number; q0: Quaternion } | null>(null)
  useEffect(() => {
    if (!selected || reducedMotion) return
    scan.current = { start: performance.now(), q0: node?.quaternion.clone() ?? new Quaternion() }
    invalidate()
  }, [selected, reducedMotion, node, invalidate])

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
    if (scan.current) {
      const t = Math.min(1, (performance.now() - scan.current.start) / SCAN_MS)
      const e = easeOutCubic(t)
      if (node) node.quaternion.copy(scan.current.q0).premultiply(spinQ.setFromAxisAngle(AXLE, SPIN_RAD * e))
      if (scanRing.current) {
        scanRing.current.visible = t < 1
        scanRing.current.position.x = side * (-WHEEL_WIDTH / 2 + WHEEL_WIDTH * e)
      }
      if (t >= 1) scan.current = null
      invalidate()
    }
    if (tireMaterials.length === 0) return
    if (flashStart.current !== null) {
      const t = (performance.now() - flashStart.current) / FLASH_MS
      if (t < 1) {
        setGlow(base + 1.6 * (1 - t) * (1 - t))
        invalidate()
        return
      }
      flashStart.current = null
      setGlow(base)
      invalidate()
      return
    }
    if (!processing) return
    setGlow(base + 0.3 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 4)))
    invalidate()
  })

  const select = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect?.(id)
  }
  const color = colors.status[status]
  // La goma del model pren el color de l'estat (tint molt baix; més fort si està seleccionada).
  useEffect(() => {
    tireMaterials.forEach((m) => {
      m.emissive = new Color(color)
      m.emissiveIntensity = base
    })
    invalidate()
  }, [color, base, tireMaterials, invalidate])

  return (
    <group position={position}>
      {/* Goma mat amb un tint del color de l'estat i llanta metàl·lica */}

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

      {/* Línia d'escàner sobre la banda de rodolament (només durant l'escaneig de selecció) */}
      <mesh ref={scanRing} visible={false} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[WHEEL_RADIUS + 0.004, 0.006, 6, 64]} />
        <meshBasicMaterial color={colors.rodi} toneMapped={false} />
      </mesh>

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
