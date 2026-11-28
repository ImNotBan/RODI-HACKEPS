import { Edges, Line, useGLTF } from '@react-three/drei'
import { useEffect, useMemo, type RefObject } from 'react'
import { BufferGeometry, Mesh, Raycaster, Vector3 } from 'three'
import { WHEEL_IDS, type WheelId } from '../../../lib/wheel-positions'
import type { VehicleViewerProps } from '../types'
import { CameraRig } from './CameraRig'
import { DamageMarker } from './DamageMarker'
import { WheelHotspot } from './WheelHotspot'
import { getSceneColors } from './colors'
import { ATLAS_GLASS_U, ATLAS_HEADLIGHT_U, ATLAS_TAILLIGHT, BODY_NODE, CAR_URL, WHEEL_NODES } from './model'

type CarModelProps = Omit<VehicleViewerProps, 'className' | 'viewMode' | 'onViewModeChange' | 'onToggleViewMode'> & {
  reducedMotion: boolean
  /** Capa DOM fixa on es munten tots els <Html> (vegeu Scene.tsx). */
  portal: RefObject<HTMLElement>
}

function asMesh(node: unknown, name: string): Mesh {
  if (!(node instanceof Mesh)) throw new Error(`car.glb: falta la malla «${name}»`)
  return node
}

/** Grups de material de la carrosseria: 0 pintura, 1 vidre (i pilots fumats), 2 fars. */
const PAINT = 0
const GLASS = 1
const LAMP = 2

/**
 * Còpia de la geometria del cos amb els triangles agrupats per material, segons la columna
 * de l'atles de color que fa servir cada triangle. La geometria del GLB no es toca.
 */
function splitBody(source: BufferGeometry): BufferGeometry {
  const g = source.clone()
  const uv = g.getAttribute('uv')
  const index = g.getIndex()
  if (!uv || !index) return g
  const near = (a: number, b: number) => Math.abs(a - b) < 0.02
  const buckets: number[][] = [[], [], []]
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i)
    const b = index.getX(i + 1)
    const c = index.getX(i + 2)
    const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3
    const v = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3
    const kind = near(u, ATLAS_GLASS_U)
      ? GLASS
      : near(u, ATLAS_TAILLIGHT.u) && v > ATLAS_TAILLIGHT.vMin
        ? GLASS
        : near(u, ATLAS_HEADLIGHT_U)
          ? LAMP
          : PAINT
    buckets[kind].push(a, b, c)
  }
  g.setIndex(buckets.flat())
  g.clearGroups()
  let start = 0
  buckets.forEach((tris, materialIndex) => {
    g.addGroup(start, tris.length, materialIndex)
    start += tris.length
  })
  return g
}

/**
 * Model del cotxe (Kenney · sedan). No fa servir els materials del GLB: carrosseria amb
 * un sol material fosc i mat amb les arestes marcades, i rodes amb el color del seu estat.
 * Les geometries són les del GLB (cau de useGLTF): no es modifiquen ni es destrueixen.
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
  const { nodes } = useGLTF(CAR_URL)
  const colors = getSceneColors()

  const body = asMesh(nodes[BODY_NODE], BODY_NODE)
  const wheelMeshes = useMemo(
    () => Object.fromEntries(WHEEL_IDS.map((id) => [id, asMesh(nodes[WHEEL_NODES[id]], WHEEL_NODES[id])])) as Record<WheelId, Mesh>,
    [nodes],
  )

  const bodyGeometry = useMemo(() => splitBody(body.geometry), [body])
  useEffect(() => () => bodyGeometry.dispose(), [bodyGeometry])

  const bodyBox = useMemo(() => {
    body.geometry.computeBoundingBox()
    return body.geometry.boundingBox!.clone().translate(body.position)
  }, [body])

  /**
   * Marcador → punt de la carrosseria: (x, y) de la vista superior (0–1) es converteix en
   * (X, Z) i es llança un raig cap avall per trobar la superfície.
   * TODO(Edmon): substituir per lib/vehicle-zones.ts quan hi hagi la taxonomia (Q-09).
   */
  const markerPositions = useMemo(() => {
    const ray = new Raycaster()
    const probe = body.clone()
    probe.updateMatrixWorld(true)
    const size = bodyBox.getSize(new Vector3())
    const center = bodyBox.getCenter(new Vector3())
    return Object.fromEntries(
      damages.map((d) => {
        // Vista superior: esquerra del dibuix = esquerra del cotxe (+X); dalt = davant (+Z)
        const x = center.x + (0.5 - d.x) * size.x * 0.92
        const z = center.z + (0.5 - d.y) * size.z * 0.92
        ray.set(new Vector3(x, bodyBox.max.y + 1, z), new Vector3(0, -1, 0))
        const hit = ray.intersectObject(probe, false)[0]
        const y = hit ? hit.point.y + 0.05 : center.y
        return [d.id, new Vector3(x, y, z)]
      }),
    ) as Record<string, Vector3>
  }, [damages, body, bodyBox])

  const focus = selectedWheel ? wheelMeshes[selectedWheel].position : null

  const orbitPoints = useMemo(() => {
    const pts: [number, number, number][] = []
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2
      pts.push([Math.cos(a) * 1.55, 0.01, Math.sin(a) * 2.05])
    }
    return pts
  }, [])


  return (
    // Sense dispose={null}: R3F allibera en desmuntar els materials i les geometries propis
    // (JSX). Les geometries del GLB arriben com a prop `geometry` i R3F no les toca: la cau
    // de useGLTF continua vàlida per al pròxim muntatge.
    <group>
      {/* Carrosseria grafit satinada, vidres gairebé negres i brillants, fars freds i suaus */}
      <mesh geometry={bodyGeometry} position={body.position}>
        <meshPhysicalMaterial
          attach="material-0"
          color={colors.body}
          roughness={0.32}
          metalness={0.55}
          clearcoat={0.8}
          clearcoatRoughness={0.3}
        />
        <meshPhysicalMaterial
          attach="material-1"
          color={colors.glass}
          roughness={0.04}
          metalness={0.3}
          clearcoat={1}
          clearcoatRoughness={0.02}
        />
        <meshStandardMaterial
          attach="material-2"
          color={colors.lamp}
          emissive={colors.lamp}
          emissiveIntensity={0.2}
          roughness={0.2}
        />
        <Edges threshold={28} color={colors.edge} transparent opacity={0.14} />
      </mesh>

      {WHEEL_IDS.map((id) => (
        <WheelHotspot
          key={id}
          id={id}
          geometry={wheelMeshes[id].geometry}
          position={wheelMeshes[id].position}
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

      {/* Plataforma de diagnosi: disc fosc i anell fi */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
        <circleGeometry args={[1.78, 96]} />
        <meshBasicMaterial color={colors.floor} transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <ringGeometry args={[1.774, 1.78, 128]} />
        <meshBasicMaterial color={colors.edge} transparent opacity={0.24} depthWrite={false} />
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

useGLTF.preload(CAR_URL)
