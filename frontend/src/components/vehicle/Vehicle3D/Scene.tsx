import { ContactShadows, Environment, Html, Lightformer, MeshReflectorMaterial, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ACESFilmicToneMapping, CanvasTexture, MathUtils, type Mesh } from 'three'
import type { VehicleViewerProps } from '../types'
import { CarModel } from './CarModel'
import { OVERVIEW_POSITION, OVERVIEW_TARGET } from './model'
import { getSceneColors } from './colors'

const ENV_URL = '/models/env/studio_small_09_1k.hdr'
const EXPOSURE = 1.05
/** Durada de la presentació de la portada (< 2 s). */
const INTRO_MS = 1700
let introPlayed = false

/** El cotxe surt de la foscor: l'exposició puja de 0 al valor final i després s'atura el bucle. */
function IntroExposure({ onDone }: { onDone: () => void }) {
  const gl = useThree((s) => s.gl)
  const start = useRef<number | null>(null)
  const done = useRef(false)
  useFrame(({ clock }) => {
    if (done.current) return
    start.current ??= clock.elapsedTime
    const t = Math.min(1, ((clock.elapsedTime - start.current) * 1000) / INTRO_MS)
    gl.toneMappingExposure = EXPOSURE * (1 - (1 - Math.min(1, t / 0.6)) ** 3)
    if (t >= 1) {
      done.current = true
      gl.toneMappingExposure = EXPOSURE
      onDone()
    }
  })
  return null
}

/** Línia de llum que recorre la carrosseria de davant a darrere (dins de l'Environment). */
function SweepLight() {
  const ref = useRef<Mesh>(null)
  const start = useRef<number | null>(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    start.current ??= clock.elapsedTime
    const t = Math.min(1, ((clock.elapsedTime - start.current) * 1000) / INTRO_MS)
    ref.current.position.z = MathUtils.lerp(7, -7, t)
    ref.current.scale.x = t >= 1 ? 0 : 16
  })
  return <Lightformer ref={ref} form="rect" intensity={6} position={[0, 4, 7]} rotation-x={Math.PI / 2} scale={[16, 0.25, 1]} />
}

export type SceneFailure = 'load-error' | 'context-lost' | 'slow'

export type SceneProps = Omit<VehicleViewerProps, 'viewMode' | 'onViewModeChange' | 'onToggleViewMode'> & {
  /** El 3D no pot continuar: VehicleViewer passa al 2D. */
  onFailure: (reason: SceneFailure) => void
}

/**
 * Captura els errors DINS del Canvas (p. ex. el GLB no es pot baixar). Si l'error sortís
 * del Canvas, React desmuntaria l'arrel de R3F enmig d'un render i llançaria una excepció.
 * Aquí no es dibuixa res i s'avisa VehicleViewer, que passa al 2D de manera ordenada.
 */
class InCanvasBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.warn('[Vehicle3D] Error a l’escena, es passa al 2D:', error)
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/** El que necessitem dels OrbitControls de Drei (makeDefault). */
interface ControlsEvents {
  addEventListener: (type: 'start' | 'end', listener: () => void) => void
  removeEventListener: (type: 'start' | 'end', listener: () => void) => void
}

/**
 * Control de rendiment propi. PerformanceMonitor de Drei compta fotogrames per interval,
 * i amb frameloop="demand" un cotxe quiet no en dibuixa gairebé cap: el confondria amb
 * un dispositiu lent. Aquí només es mesura mentre l'usuari gira el cotxe (start/end dels
 * OrbitControls), i durant el gest compten TOTS els fotogrames, també els molt lents.
 * Primer baixa la resolució; si continua lent, passa al 2D.
 */
function PerformanceGuard({ onDegrade, onFail }: { onDegrade: () => void; onFail: () => void }) {
  const controls = useThree((s) => s.controls) as unknown as ControlsEvents | null
  const active = useRef(false)
  const samples = useRef<number[]>([])
  const strikes = useRef(0)

  const evaluate = (min: number) => {
    if (samples.current.length < min) return
    const avg = samples.current.reduce((a, b) => a + b, 0) / samples.current.length
    samples.current = []
    if (avg > 1 / 24) {
      strikes.current += 1
      if (strikes.current === 1) onDegrade()
      else onFail()
    }
  }

  useEffect(() => {
    if (!controls) return
    const start = () => {
      active.current = true
      samples.current = []
    }
    const end = () => {
      active.current = false
      evaluate(5) // un gest curt però molt lent també compta
    }
    controls.addEventListener('start', start)
    controls.addEventListener('end', end)
    return () => {
      controls.removeEventListener('start', start)
      controls.removeEventListener('end', end)
    }
  })

  useFrame((_, delta) => {
    if (!active.current) return
    samples.current.push(Math.min(delta, 1))
    evaluate(30)
  })
  return null
}

/** Context WebGL perdut → 2D. El listener es retira en desmuntar, abans que R3F destrueixi el context. */
function ContextLossWatcher({ onLost }: { onLost: () => void }) {
  const canvas = useThree((s) => s.gl.domElement)
  const onLostRef = useRef(onLost)
  useEffect(() => {
    onLostRef.current = onLost
  }, [onLost])
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault()
      onLostRef.current()
    }
    canvas.addEventListener('webglcontextlost', handler)
    return () => canvas.removeEventListener('webglcontextlost', handler)
  }, [canvas])
  return null
}

/**
 * Evita que les etiquetes de les rodes s'encavalquin (p. ex. DE i PE a la vista general,
 * que queden a la mateixa banda). Després de cada fotograma, l'etiqueta més propera a la
 * càmera es queda al seu lloc i les que la toquen pugen just per sobre. Els marcadors de
 * danys no es mouen: l'etiqueta que en toca un s'aparta pel costat més curt (amunt o de
 * costat). Cap etiqueta surt del visor. Només mou etiquetes DOM (translate): el 3D no canvia.
 */
type Box = { left: number; right: number; top: number; bottom: number; fixed?: boolean }

function LabelDeclutter({ portal }: { portal: RefObject<HTMLElement> }) {
  useFrame(() => {
    const root = portal.current
    if (!root) return
    const GAP = 4
    const bounds = root.getBoundingClientRect()
    const placed: Box[] = [...root.querySelectorAll<HTMLElement>('[data-damage-marker]')].map((el) => {
      const r = el.getBoundingClientRect()
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, fixed: true }
    })
    const items = [...root.querySelectorAll<HTMLElement>('[data-wheel-label]:not([data-far="true"])')]
      .map((el) => {
        const sx = Number(el.dataset.sx ?? 0)
        const sy = Number(el.dataset.sy ?? 0)
        const r = el.getBoundingClientRect()
        // Posició sense el desplaçament que ja té aplicat
        return { el, dist: Number(el.dataset.dist ?? 0), left: r.left - sx, right: r.right - sx, top: r.top - sy, bottom: r.bottom - sy }
      })
      .sort((a, b) => a.dist - b.dist)

    for (const it of items) {
      const box: Box = { left: it.left, right: it.right, top: it.top, bottom: it.bottom }
      // Dins del visor: l'escena talla el que en surt
      const inset = 6
      const clampX =
        box.right > bounds.right - inset ? bounds.right - inset - box.right : box.left < bounds.left + inset ? bounds.left + inset - box.left : 0
      box.left += clampX
      box.right += clampX
      for (let pass = 0; pass <= placed.length; pass++) {
        const hit = placed.find(
          (p) => box.left < p.right + GAP && box.right > p.left - GAP && box.top < p.bottom + GAP && box.bottom > p.top - GAP,
        )
        if (!hit) break
        const moves: [number, number][] = [[0, hit.top - GAP - box.bottom]]
        if (hit.fixed) {
          const toRight = hit.right + GAP - box.left
          const toLeft = hit.left - GAP - box.right
          if (box.right + toRight <= bounds.right - inset) moves.push([toRight, 0])
          if (box.left + toLeft >= bounds.left + inset) moves.push([toLeft, 0])
        }
        const [dx, dy] = moves.reduce((a, b) => (Math.abs(b[0]) + Math.abs(b[1]) < Math.abs(a[0]) + Math.abs(a[1]) ? b : a))
        box.left += dx
        box.right += dx
        box.top += dy
        box.bottom += dy
      }
      placed.push(box)
      const sx = Math.round(box.left - it.left)
      const sy = Math.round(box.top - it.top)
      if (Number(it.el.dataset.sx ?? 0) !== sx || Number(it.el.dataset.sy ?? 0) !== sy) {
        it.el.dataset.sx = String(sx)
        it.el.dataset.sy = String(sy)
        it.el.style.transform = sx || sy ? `translate(${sx}px, ${sy}px)` : ''
      }
    }
  })
  return null
}

function Loading({ portal }: { portal: RefObject<HTMLElement> }) {
  return (
    <Html center portal={portal}>
      <span role="status" className="rounded-full border border-line-2 bg-surface/90 px-3 py-1.5 text-xs whitespace-nowrap text-fg-2">
        Carregant el model 3D…
      </span>
    </Html>
  )
}

/**
 * Terra d'estudi negre amb un reflex molt suau del cotxe; la boira l'esvaeix cap al fons.
 * Resolució del reflex baixa al mòbil (256) per rendiment.
 */
function Floor() {
  const colors = getSceneColors()
  const fade = useMemo(() => {
    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    g.addColorStop(0, '#000')
    g.addColorStop(0.2, '#000')
    g.addColorStop(0.5, '#fff')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
    return new CanvasTexture(canvas)
  }, [])
  useEffect(() => () => fade.dispose(), [fade])
  const small = typeof window !== 'undefined' && window.innerWidth < 768
  return (
    <>
      <fog attach="fog" args={[colors.bg, 5, 11]} />
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]}>
        <circleGeometry args={[10, 64]} />
        <MeshReflectorMaterial
          resolution={small ? 256 : 512}
          blur={[400, 120]}
          mixBlur={1}
          mixStrength={small ? 2.2 : 3}
          mirror={0}
          roughness={0.95}
          metalness={0}
          envMapIntensity={0.08}
          depthScale={0.8}
          minDepthThreshold={0.3}
          maxDepthThreshold={1.2}
          color={colors.floor}
        />
      </mesh>
      {/* Vel radial: transparent sota el cotxe i opac cap a les vores (el reflex no aplica la boira) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, 0]} renderOrder={1}>
        <circleGeometry args={[10, 64]} />
        <meshBasicMaterial color={colors.bg} alphaMap={fade} transparent depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
    </>
  )
}

/**
 * Escena 3D: Canvas amb frameloop="demand" (només dibuixa quan cal), sense ombres en temps
 * real (ContactShadows es calcula un sol cop) i sense HDR d'internet (llums locals).
 */
export default function Scene({ className = '', onFailure, ambient = false, ...props }: SceneProps) {
  const [dpr, setDpr] = useState<[number, number]>([1, 2])
  const reducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // Presentació de la portada: un sol cop per sessió i mai amb reduced-motion
  const [intro, setIntro] = useState(() => ambient && !reducedMotion && !introPlayed)
  /**
   * Capa DOM fixa per a tots els <Html> de Drei. Sense `portal`, el primer <Html> es munta
   * abans que R3F connecti els esdeveniments, canvia de contenidor i es queda buit
   * (desapareixia l'etiqueta DE o el «Dany 1»). Amb un contenidor estable no passa.
   */
  const overlayRef = useRef<HTMLDivElement>(null) as RefObject<HTMLElement>
  return (
    <div className={`relative h-full w-full ${className}`}>
      {/* Abans del Canvas al DOM: la ref ja existeix quan R3F munta els <Html>. */}
      <div
        ref={overlayRef as RefObject<HTMLDivElement>}
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
      />
      <Canvas
        frameloop={intro ? 'always' : 'demand'}
        dpr={dpr}
        shadows={false}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        camera={{ position: OVERVIEW_POSITION, fov: 32, near: 0.1, far: 50 }}
        onCreated={({ gl }) => {
          // ACES Filmic amb l'exposició ajustada a l'estudi fosc (la presentació la puja des de 0)
          gl.toneMapping = ACESFilmicToneMapping
          gl.toneMappingExposure = intro ? 0 : EXPOSURE
        }}
        onPointerMissed={() => document.body.style.removeProperty('cursor')}
        aria-hidden
      >
        {/* Clau suau i llum de contorn freda darrere (retalla la silueta sobre el fons fosc) */}
        <hemisphereLight args={['#cfd6df', '#050608', 0.25]} />
        <directionalLight position={[3, 6, 4]} intensity={0.5} />
        <directionalLight position={[-4, 3, -5]} intensity={1.8} color="#c4d2e2" />
        {/* Reflexos: HDRI d'estudi local (Poly Haven, CC0) + tires de llum. El fons NO es veu: és el de l'app. */}
        <Environment files={ENV_URL} resolution={256} frames={intro ? Infinity : 1} environmentIntensity={0.85}>
          {/* Tires laterals: el reflex horitzontal que dibuixa la línia de cintura a les portes */}
          <Lightformer form="rect" intensity={2.6} position={[-6, 1.3, 0]} rotation-y={Math.PI / 2} scale={[14, 0.32, 1]} />
          <Lightformer form="rect" intensity={2.6} position={[6, 1.3, 0]} rotation-y={-Math.PI / 2} scale={[14, 0.32, 1]} />
          {/* Softbox llarg sobre el capó i el sostre */}
          <Lightformer form="rect" intensity={1.6} position={[0, 6, 0.4]} rotation-x={Math.PI / 2} scale={[1.2, 7, 1]} />
          {/* Contorn: pantalla freda darrere */}
          <Lightformer form="rect" intensity={1.4} position={[0, 2.4, -7]} scale={[9, 2.2, 1]} color="#c8d6e6" />
          {intro && <SweepLight />}
        </Environment>

        <InCanvasBoundary onError={() => onFailure('load-error')}>
          <Suspense fallback={<Loading portal={overlayRef} />}>
            <CarModel {...props} showLabels={ambient ? false : props.showLabels} reducedMotion={reducedMotion} portal={overlayRef} />
            {/* Després del model: es subscriu més tard i llegeix les etiquetes ja col·locades */}
            <LabelDeclutter portal={overlayRef} />
            <Floor />
            <ContactShadows position={[0, 0.003, 0]} opacity={0.75} scale={5} blur={2.8} far={1.4} resolution={256} frames={1} color="#000000" />
            <ContactShadows position={[0, 0.004, 0]} opacity={0.9} scale={3.4} blur={0.9} far={0.22} resolution={256} frames={1} color="#000000" />
          </Suspense>
        </InCanvasBoundary>

        <OrbitControls
          makeDefault
          target={OVERVIEW_TARGET}
          enablePan={false}
          enableRotate={!ambient}
          enableZoom={!ambient}
          enableDamping={!reducedMotion}
          dampingFactor={0.12}
          minDistance={2.4}
          maxDistance={9}
          minPolarAngle={0.25}
          maxPolarAngle={1.45}
        />

        {intro && <IntroExposure onDone={() => { introPlayed = true; setIntro(false) }} />}
        <PerformanceGuard onDegrade={() => setDpr([1, 1])} onFail={() => onFailure('slow')} />
        <ContextLossWatcher onLost={() => onFailure('context-lost')} />
      </Canvas>
    </div>
  )
}
