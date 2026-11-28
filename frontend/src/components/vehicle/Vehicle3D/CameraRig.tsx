import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { OVERVIEW_POSITION, OVERVIEW_TARGET } from './model'

/** El que necessitem dels OrbitControls de Drei (makeDefault). */
interface OrbitLike {
  target: Vector3
  update: () => void
  addEventListener: (type: 'start', listener: () => void) => void
  removeEventListener: (type: 'start', listener: () => void) => void
}

interface CameraRigProps {
  /** Centre de la roda enfocada (coordenades del món) o null per a la vista general. */
  focus: Vector3 | null
  reducedMotion: boolean
}

/** Radi d'una esfera que conté el cotxe i la plataforma, amb marge. */
const FRAME_RADIUS = 1.9

/** Distància perquè l'esfera càpiga sencera, sigui el visor ample o alt. */
function fitDistance(camera: PerspectiveCamera, aspect: number) {
  const vfov = MathUtils.degToRad(camera.fov)
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect)
  return FRAME_RADIUS / Math.sin(Math.min(vfov, hfov) / 2)
}

/**
 * Enquadra el cotxe segons la proporció del visor, enfoca la roda seleccionada i torna a la
 * vista general quan es desselecciona. Si l'usuari gira el cotxe, l'animació s'atura.
 */
export function CameraRig({ focus, reducedMotion }: CameraRigProps) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const controls = useThree((s) => s.controls) as unknown as OrbitLike | null
  const invalidate = useThree((s) => s.invalidate)
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height))
  const goal = useRef<{ pos: Vector3; target: Vector3 } | null>(null)
  const snap = useRef(true) // la primera vegada, sense animació

  const fx = focus?.x
  const fy = focus?.y
  const fz = focus?.z

  useEffect(() => {
    const target = new Vector3(...OVERVIEW_TARGET)
    const dir = new Vector3(...OVERVIEW_POSITION).sub(target).normalize()
    const dist = fitDistance(camera, aspect)
    if (fx === undefined || fy === undefined || fz === undefined) {
      goal.current = { pos: target.clone().addScaledVector(dir, dist), target }
    } else {
      const side = Math.sign(fx) || 1
      const front = Math.sign(fz) || 1
      const wheelDir = new Vector3(side * 1.4, 0.75, front * 1).normalize()
      goal.current = {
        pos: new Vector3(fx, fy, fz).addScaledVector(wheelDir, Math.max(2.6, dist * 0.5)),
        target: new Vector3(fx * 0.5, 0.35, fz * 0.7),
      }
    }
    invalidate()
  }, [fx, fy, fz, aspect, camera, invalidate])

  useEffect(() => {
    if (!controls) return
    const stop = () => {
      goal.current = null
    }
    controls.addEventListener('start', stop)
    return () => controls.removeEventListener('start', stop)
  }, [controls])

  useFrame((_, delta) => {
    const g = goal.current
    if (!g || !controls) return
    const k = reducedMotion || snap.current ? 1 : 1 - Math.exp(-delta * 5)
    snap.current = false
    camera.position.lerp(g.pos, k)
    controls.target.lerp(g.target, k)
    controls.update()
    if (camera.position.distanceTo(g.pos) < 0.005 && controls.target.distanceTo(g.target) < 0.005) {
      goal.current = null
    } else {
      invalidate()
    }
  })

  return null
}
