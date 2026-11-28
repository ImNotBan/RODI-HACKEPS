import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from 'three'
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

/**
 * Radi d'una esfera que conté el cotxe, amb marge. En vertical (mòbil) la vista 3/4 frontal
 * projecta el cotxe més estret que l'esfera: s'hi pot acostar més.
 */
const FRAME_RADIUS = 1.5
const FRAME_RADIUS_PORTRAIT = 1.3

/** Durada de l'acostament a una roda i del retorn a la vista general. */
const DURATION_MS = 400
/** Entrada: el cotxe gira uns 25° i s'atura. */
const ENTRANCE_MS = 1200
const ENTRANCE_ANGLE = MathUtils.degToRad(30)

/** Corba de sortida (com cubic-bezier(0.22, 1, 0.36, 1)): ràpida al principi i frena suau, sense rebot. */
const easeOutQuart = (t: number) => 1 - (1 - t) ** 4

/** Distància perquè l'esfera càpiga sencera, sigui el visor ample o alt. */
function fitDistance(camera: PerspectiveCamera, aspect: number) {
  const vfov = MathUtils.degToRad(camera.fov)
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect)
  return (aspect < 1.2 ? FRAME_RADIUS_PORTRAIT : FRAME_RADIUS) / Math.sin(Math.min(vfov, hfov) / 2)
}

interface Tween {
  pos: Vector3
  target: Vector3
  /** Punt de partida (s'omple al primer fotograma de la transició). */
  from: { target: Vector3; offset: Spherical } | null
  to: Spherical
  start: number
  duration: number
}

/**
 * Enquadra el cotxe segons la proporció del visor, enfoca la roda seleccionada i torna a la
 * vista general quan es desselecciona. La càmera fa un arc al voltant del cotxe (coordenades
 * esfèriques) en 450 ms amb una corba de sortida; en entrar, el cotxe gira 25° i s'atura (1,2 s).
 * Amb prefers-reduced-motion salta directament. Si l'usuari gira el cotxe, la transició s'atura.
 */
export function CameraRig({ focus, reducedMotion }: CameraRigProps) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const controls = useThree((s) => s.controls) as unknown as OrbitLike | null
  const invalidate = useThree((s) => s.invalidate)
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height))
  const tween = useRef<Tween | null>(null)
  const snap = useRef(true) // la primera vegada, sense animació

  const fx = focus?.x
  const fy = focus?.y
  const fz = focus?.z

  useEffect(() => {
    let pos: Vector3
    let target: Vector3
    if (fx === undefined || fy === undefined || fz === undefined) {
      target = new Vector3(...OVERVIEW_TARGET)
      const dir = new Vector3(...OVERVIEW_POSITION).sub(target).normalize()
      pos = target.clone().addScaledVector(dir, fitDistance(camera, aspect))
    } else {
      const side = Math.sign(fx) || 1
      const front = Math.sign(fz) || 1
      const wheelDir = new Vector3(side * 1.4, 0.75, front * 1).normalize()
      // En vertical, el full del detall tapa la meitat inferior: la càmera mira per sota de la roda
      // perquè quedi al terç superior del visor, i s'allunya prou per veure-hi el pas de roda.
      const portrait = aspect < 1
      pos = new Vector3(fx, fy, fz).addScaledVector(wheelDir, portrait ? 3.8 : Math.max(2.6, fitDistance(camera, aspect) * 0.5))
      target = new Vector3(fx * 0.6, portrait ? -0.45 : 0.35, fz * 0.75)
    }
    tween.current = {
      pos,
      target,
      from: null,
      to: new Spherical().setFromVector3(pos.clone().sub(target)),
      start: 0,
      duration: DURATION_MS,
    }
    invalidate()
  }, [fx, fy, fz, aspect, camera, invalidate])

  useEffect(() => {
    if (!controls) return
    const stop = () => {
      tween.current = null
    }
    controls.addEventListener('start', stop)
    return () => controls.removeEventListener('start', stop)
  }, [controls])

  useFrame(() => {
    const tw = tween.current
    if (!tw || !controls) return

    if (reducedMotion) {
      snap.current = false
      camera.position.copy(tw.pos)
      controls.target.copy(tw.target)
      controls.update()
      tween.current = null
      invalidate()
      return
    }
    if (snap.current) {
      // Entrada: la càmera comença 25° girada i arriba a la vista general en 1,2 s.
      snap.current = false
      controls.target.copy(tw.target)
      const offset = tw.pos.clone().sub(tw.target).applyAxisAngle(new Vector3(0, 1, 0), ENTRANCE_ANGLE)
      camera.position.copy(tw.target).add(offset)
      controls.update()
      tw.duration = ENTRANCE_MS
    }

    const now = performance.now()
    if (!tw.from) {
      tw.from = {
        target: controls.target.clone(),
        offset: new Spherical().setFromVector3(camera.position.clone().sub(controls.target)),
      }
      tw.start = now
      // Gir pel camí curt
      const dTheta = tw.to.theta - tw.from.offset.theta
      tw.to.theta -= Math.round(dTheta / (2 * Math.PI)) * 2 * Math.PI
    }

    const t = Math.min(1, (now - tw.start) / tw.duration)
    const k = easeOutQuart(t)
    const { target: ft, offset: fo } = tw.from
    controls.target.lerpVectors(ft, tw.target, k)
    const s = new Spherical(
      MathUtils.lerp(fo.radius, tw.to.radius, k),
      MathUtils.lerp(fo.phi, tw.to.phi, k),
      MathUtils.lerp(fo.theta, tw.to.theta, k),
    )
    camera.position.setFromSpherical(s).add(controls.target)
    controls.update()

    if (t >= 1) tween.current = null
    invalidate()
  })

  return null
}
