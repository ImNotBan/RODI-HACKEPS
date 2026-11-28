import { Line, RoundedBox } from '@react-three/drei'
import { useEffect, useMemo, type RefObject } from 'react'
import { CanvasTexture, DoubleSide, Mesh, Raycaster, Vector3 } from 'three'
import { WHEEL_IDS, type WheelId } from '../../../lib/wheel-positions'
import type { VehicleViewerProps } from '../types'
import { CameraRig } from './CameraRig'
import { DamageMarker } from './DamageMarker'
import { WheelHotspot } from './WheelHotspot'
import { getSceneColors } from './colors'
import { WHEEL_CENTERS } from './model'
import { DETAILS, buildSedan, buildWheel } from './sedan'

type CarModelProps = Omit<VehicleViewerProps, 'className' | 'viewMode' | 'onViewModeChange' | 'onToggleViewMode'> & {
  reducedMotion: boolean
  /** Capa DOM fixa on es munten tots els <Html> (vegeu Scene.tsx). */
  portal: RefObject<HTMLElement>
}

/** Grups de material de la roda (vegeu buildWheel). */
const TIRE = 0
const RIM = 1
const BRAKE = 2

/** Terra d'estudi: màscara radial perquè s'esvaeixi sense vora visible. */
function floorFade(): CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  gradient.addColorStop(0, '#ffffff')
  gradient.addColorStop(0.4, '#7a7a7a')
  gradient.addColorStop(0.75, '#000000')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)
  return new CanvasTexture(canvas)
}

/**
 * Berlina genèrica generada per codi (sedan.ts) amb materials d'estudi: pintura grafit
 * metal·litzada amb vernís, vidres fumats, fars LED i pilot continu sobris, goma mat i llanta
 * metàl·lica. Les rodes mantenen el color del seu estat, l'anell groc i les etiquetes.
 */
export function CarModel({
  wheels,
  damages = [],
  selectedWheel = null,
  selectedDamage = null,
  onSelectWheel,
  onSelectDamage,
  showOrbit = false,
  showLabels = true,
  reducedMotion,
  portal,
}: CarModelProps) {
  const colors = getSceneColors()

  const sedan = useMemo(buildSedan, [])
  useEffect(() => () => Object.values(sedan).forEach((g) => g.dispose()), [sedan])

  const wheelGeometries = useMemo(() => ({ left: buildWheel(1), right: buildWheel(-1) }), [])
  useEffect(() => () => Object.values(wheelGeometries).forEach((g) => g.dispose()), [wheelGeometries])

  const centers = useMemo(
    () => Object.fromEntries(WHEEL_IDS.map((id) => [id, new Vector3(...WHEEL_CENTERS[id])])) as Record<WheelId, Vector3>,
    [],
  )

  const floorAlpha = useMemo(floorFade, [])
  useEffect(() => () => floorAlpha.dispose(), [floorAlpha])

  /**
   * Marcador → punt de la carrosseria: (x, y) de la vista superior (0–1) es converteix en
   * (X, Z) i es llança un raig cap avall per trobar la superfície.
   * (x, y) ve de lib/damage-zones.ts; la taxonomia definitiva de zones està pendent (Q-09).
   */
  const markerPositions = useMemo(() => {
    const ray = new Raycaster()
    const probe = new Mesh(sedan.hull)
    probe.updateMatrixWorld(true)
    sedan.hull.computeBoundingBox()
    const box = sedan.hull.boundingBox!
    const size = box.getSize(new Vector3())
    const center = box.getCenter(new Vector3())
    return Object.fromEntries(
      damages.map((d) => {
        // Vista superior: esquerra del dibuix = esquerra del cotxe (+X); dalt = davant (+Z)
        const x = center.x + (0.5 - d.x) * size.x * 0.92
        const z = center.z + (0.5 - d.y) * size.z * 0.92
        ray.set(new Vector3(x, box.max.y + 1, z), new Vector3(0, -1, 0))
        const hit = ray.intersectObject(probe, false)[0]
        const y = hit ? hit.point.y + 0.05 : center.y
        return [d.id, new Vector3(x, y, z)]
      }),
    ) as Record<string, Vector3>
  }, [damages, sedan])

  const focus = selectedWheel ? centers[selectedWheel] : null

  const orbitPoints = useMemo(() => {
    const pts: [number, number, number][] = []
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2
      pts.push([Math.cos(a) * 1.55, 0.01, Math.sin(a) * 2.05])
    }
    return pts
  }, [])

  return (
    // Sense dispose={null}: R3F allibera en desmuntar els materials propis (JSX). Les geometries
    // es creen aquí (useMemo) i s'alliberen als efectes de dalt.
    <group>
      {/* Carrosseria i sostre: pintura grafit metal·litzada amb vernís (configurador de concessionari) */}
      <mesh geometry={sedan.paint}>
        <meshPhysicalMaterial
          color={colors.body}
          metalness={0.7}
          roughness={0.35}
          clearcoat={1}
          clearcoatRoughness={0.08}
          envMapIntensity={1.35}
        />
      </mesh>
      {/* Habitacle: vidre gairebé negre amb reflex net */}
      <mesh geometry={sedan.glass}>
        <meshPhysicalMaterial
          color={colors.glass}
          metalness={0.1}
          roughness={0.05}
          clearcoat={1}
          clearcoatRoughness={0.02}
          envMapIntensity={1.6}
        />
      </mesh>
      {/* Plàstic negre brillant: passos de roda, xassís, faldons, pilar B i línies de porta */}
      <mesh geometry={sedan.trim}>
        <meshStandardMaterial color={colors.trim} metalness={0.1} roughness={0.5} envMapIntensity={0.5} side={DoubleSide} />
      </mesh>
      {/* Alumini satinat: filet de les finestres i manetes */}
      <mesh geometry={sedan.chrome}>
        <meshStandardMaterial color={colors.rim} metalness={1} roughness={0.28} envMapIntensity={1.2} />
      </mesh>

      {/* Fars LED, pilot posterior continu, reixeta i matrícules sense text */}
      {DETAILS.headlights.map((h, i) => (
        <RoundedBox key={i} args={h.size} radius={0.012} smoothness={2} position={h.position}>
          <meshStandardMaterial color={colors.lamp} emissive={colors.lamp} emissiveIntensity={0.45} roughness={0.15} metalness={0.2} />
        </RoundedBox>
      ))}
      <RoundedBox args={DETAILS.taillight.size} radius={0.012} smoothness={2} position={DETAILS.taillight.position}>
        <meshStandardMaterial color={colors.tail} emissive={colors.tail} emissiveIntensity={0.6} roughness={0.2} />
      </RoundedBox>
      <RoundedBox args={DETAILS.grille.size} radius={0.02} smoothness={2} position={DETAILS.grille.position}>
        <meshStandardMaterial color={colors.trim} metalness={0.2} roughness={0.45} />
      </RoundedBox>
      {DETAILS.plates.map((p, i) => (
        <mesh key={i} position={p.position}>
          <boxGeometry args={p.size} />
          <meshStandardMaterial color={colors.plate} roughness={0.6} />
        </mesh>
      ))}

      {WHEEL_IDS.map((id) => (
        <WheelHotspot
          key={id}
          id={id}
          geometry={centers[id].x > 0 ? wheelGeometries.left : wheelGeometries.right}
          tireGroup={TIRE}
          rimGroup={RIM}
          brakeGroup={BRAKE}
          position={centers[id]}
          status={wheels[id]}
          selected={selectedWheel === id}
          showLabel={showLabels}
          portal={portal}
          colors={colors}
          reducedMotion={reducedMotion}
          onSelect={onSelectWheel}
        />
      ))}

      {damages.map((d) => (
        <DamageMarker
          key={d.id}
          id={d.id}
          number={d.number}
          position={markerPositions[d.id]}
          selected={selectedDamage === d.id}
          onSelect={onSelectDamage}
          portal={portal}
        />
      ))}

      {/* Terra d'estudi fosc amb un reflex subtil de les caixes de llum; s'esvaeix a les vores */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
        <circleGeometry args={[2.8, 96]} />
        <meshStandardMaterial
          color={colors.floor}
          metalness={0}
          roughness={0.8}
          envMapIntensity={0.06}
          alphaMap={floorAlpha}
          transparent
          depthWrite={false}
        />
      </mesh>
      {/* Guia de la volta de 360°: comença al davant dret (DD), on acaba l'última roda */}
      {showOrbit && (
        <>
          <Line points={orbitPoints} color={colors.edge} lineWidth={1.2} dashed dashSize={0.12} gapSize={0.1} />
          <mesh position={[-1.55 * Math.cos(0.5), 0.05, 2.05 * Math.sin(0.5)]}>
            <sphereGeometry args={[0.06, 16, 16]} />
            <meshBasicMaterial color={colors.edge} />
          </mesh>
        </>
      )}

      <CameraRig focus={focus} reducedMotion={reducedMotion} />
    </group>
  )
}

