import { ContactShadows, Environment, Html, Lightformer, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, Suspense, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { VehicleViewerProps } from '../types'
import { CarModel } from './CarModel'
import { OVERVIEW_POSITION, OVERVIEW_TARGET } from './model'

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

function Loading({ portal }: { portal: RefObject<HTMLElement> }) {
  return (
    <Html center portal={portal}>
      <span className="rounded-full bg-surface px-3 py-1.5 text-xs whitespace-nowrap text-fg-2">Carregant el model 3D…</span>
    </Html>
  )
}

/**
 * Escena 3D: Canvas amb frameloop="demand" (només dibuixa quan cal), sense ombres en temps
 * real (ContactShadows es calcula un sol cop) i sense HDR d'internet (llums locals).
 */
export default function Scene({ className = '', onFailure, ...props }: SceneProps) {
  const [dpr, setDpr] = useState<[number, number]>([1, 2])
  /**
   * Capa DOM fixa per a tots els <Html> de Drei. Sense `portal`, el primer <Html> es munta
   * abans que R3F connecti els esdeveniments, canvia de contenidor i es queda buit
   * (desapareixia l'etiqueta DE o el «Dany 1»). Amb un contenidor estable no passa.
   */
  const overlayRef = useRef<HTMLDivElement>(null) as RefObject<HTMLElement>
  const reducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  return (
    <div className={`relative h-full w-full ${className}`}>
      {/* Abans del Canvas al DOM: la ref ja existeix quan R3F munta els <Html>. */}
      <div
        ref={overlayRef as RefObject<HTMLDivElement>}
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
      />
      <Canvas
        frameloop="demand"
        dpr={dpr}
        shadows={false}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        camera={{ position: OVERVIEW_POSITION, fov: 35, near: 0.1, far: 50 }}
        onPointerMissed={() => document.body.style.removeProperty('cursor')}
        aria-hidden
      >
        {/* Llum d'estudi local (sense HDR d'internet): clau, contra freda i un farciment baix */}
        <hemisphereLight args={['#c9d1dc', '#050608', 0.35]} />
        <directionalLight position={[3, 6, 4]} intensity={1.5} />
        <directionalLight position={[-4, 2.5, -5]} intensity={1.2} color="#a9bfd6" />
        <directionalLight position={[0, 1, 6]} intensity={0.25} />
        {/* Reflexos: caixes de llum renderitzades un sol cop a un cubemap */}
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={1.1} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[5, 2.5, 1]} />
          <Lightformer form="rect" intensity={1.6} position={[-5, 1.4, 0]} rotation-y={Math.PI / 2} scale={[9, 0.5, 1]} />
          <Lightformer form="rect" intensity={1.6} position={[5, 1.4, 0]} rotation-y={-Math.PI / 2} scale={[9, 0.5, 1]} />
          <Lightformer form="ring" intensity={0.8} position={[0, 2, 6]} scale={2} color="#d6dee8" />
        </Environment>

        <InCanvasBoundary onError={() => onFailure('load-error')}>
          <Suspense fallback={<Loading portal={overlayRef} />}>
            <CarModel {...props} reducedMotion={reducedMotion} portal={overlayRef} />
            <ContactShadows position={[0, 0.003, 0]} opacity={0.8} scale={5} blur={2.6} far={1.4} resolution={512} frames={1} color="#000000" />
          </Suspense>
        </InCanvasBoundary>

        <OrbitControls
          makeDefault
          target={OVERVIEW_TARGET}
          enablePan={false}
          enableDamping
          dampingFactor={0.12}
          minDistance={2.4}
          maxDistance={12}
          minPolarAngle={0.25}
          maxPolarAngle={1.45}
        />

        <PerformanceGuard onDegrade={() => setDpr([1, 1])} onFail={() => onFailure('slow')} />
        <ContextLossWatcher onLost={() => onFailure('context-lost')} />
      </Canvas>
    </div>
  )
}
