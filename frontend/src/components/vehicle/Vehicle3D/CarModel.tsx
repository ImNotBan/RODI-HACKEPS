import { Line, useGLTF } from '@react-three/drei'
import { useEffect, useMemo, type RefObject } from 'react'
import { BufferGeometry, CanvasTexture, Mesh, Raycaster, Vector3 } from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { WHEEL_IDS, type WheelId } from '../../../lib/wheel-positions'
import type { VehicleViewerProps } from '../types'
import { CameraRig } from './CameraRig'
import { DamageMarker } from './DamageMarker'
import { WheelHotspot } from './WheelHotspot'
import { getSceneColors } from './colors'
import { ATLAS, BODY_NODE, CAR_URL, CREASE_ANGLE, WHEEL_NODES } from './model'

type CarModelProps = Omit<VehicleViewerProps, 'className' | 'viewMode' | 'onViewModeChange' | 'onToggleViewMode'> & {
  reducedMotion: boolean
  /** Capa DOM fixa on es munten tots els <Html> (vegeu Scene.tsx). */
  portal: RefObject<HTMLElement>
}

function asMesh(node: unknown, name: string): Mesh {
  if (!(node instanceof Mesh)) throw new Error(`car.glb: falta la malla «${name}»`)
  return node
}

/** Grups de material de la carrosseria (ordre dels material-N). */
const PAINT = 0
const GLASS = 1
const HEADLIGHT = 2
const TAILLIGHT = 3
const TRIM = 4
const PLATE = 5
const BODY_GROUPS = 6

/** Grups de material de la roda (vegeu WheelHotspot). */
const TIRE = 0
const RIM = 1

const near = (a: number, b: number) => Math.abs(a - b) < 0.02

function bodyPart(u: number, v: number): number {
  if (near(u, ATLAS.glassU)) return GLASS
  if (near(u, ATLAS.headlightU)) return HEADLIGHT
  if (near(u, ATLAS.darkU)) return v > ATLAS.tailVMin ? TAILLIGHT : TRIM
  if (near(u, ATLAS.paintU) && v > ATLAS.plateVMin) return PLATE
  return PAINT
}

const wheelPart = (u: number) => (near(u, ATLAS.rimU) ? RIM : TIRE)

/**
 * Còpia de la geometria amb normals suavitzades (les arestes més vives que CREASE_ANGLE es
 * mantenen) i els triangles agrupats per material segons la columna de l'atles que fan
 * servir. La geometria del GLB (cau de useGLTF) no es toca.
 */
function splitByAtlas(source: BufferGeometry, groups: number, classify: (u: number, v: number) => number): BufferGeometry {
  const base = source.clone()
  base.deleteAttribute('tangent')
  const g = toCreasedNormals(base, CREASE_ANGLE) // no indexada: 3 vèrtexs per triangle
  if (g !== base) base.dispose()
  const uv = g.getAttribute('uv')
  if (!uv) return g
  const buckets: number[][] = Array.from({ length: groups }, () => [])
  for (let i = 0; i < g.getAttribute('position').count; i += 3) {
    const u = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3
    const v = (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3
    buckets[classify(u, v)].push(i, i + 1, i + 2)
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

/** Terra d'estudi: màscara radial perquè s'esvaeixi sense vora visible. */
function floorFade(): CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  gradient.addColorStop(0, '#ffffff')
  gradient.addColorStop(0.5, '#8c8c8c')
  gradient.addColorStop(1, '#000000')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)
  return new CanvasTexture(canvas)
}

/**
 * Model del cotxe (geometria Kenney · sedan, CC0) amb materials d'estudi propis: pintura
 * grafit metal·litzada amb vernís, vidres fumats, fars i pilots sobris, plàstics satinats,
 * goma mat i llanta metàl·lica. Les rodes mantenen el color del seu estat.
 * Les geometries del GLB (cau de useGLTF) no es modifiquen ni es destrueixen.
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

  const bodyGeometry = useMemo(() => splitByAtlas(body.geometry, BODY_GROUPS, bodyPart), [body])
  useEffect(() => () => bodyGeometry.dispose(), [bodyGeometry])

  const wheelGeometries = useMemo(
    () =>
      Object.fromEntries(
        WHEEL_IDS.map((id) => [id, splitByAtlas(wheelMeshes[id].geometry, 2, wheelPart)]),
      ) as Record<WheelId, BufferGeometry>,
    [wheelMeshes],
  )
  useEffect(() => () => Object.values(wheelGeometries).forEach((g) => g.dispose()), [wheelGeometries])

  const floorAlpha = useMemo(floorFade, [])
  useEffect(() => () => floorAlpha.dispose(), [floorAlpha])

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
      {/* Carrosseria: un material per peça, segons l'atles (vegeu bodyPart) */}
      <mesh geometry={bodyGeometry} position={body.position}>
        <meshPhysicalMaterial
          attach={`material-${PAINT}`}
          color={colors.body}
          metalness={0.35}
          roughness={0.34}
          clearcoat={1}
          clearcoatRoughness={0.04}
          envMapIntensity={1.4}
        />
        <meshPhysicalMaterial
          attach={`material-${GLASS}`}
          color={colors.glass}
          metalness={0.1}
          roughness={0.05}
          clearcoat={1}
          clearcoatRoughness={0}
          envMapIntensity={2.4}
        />
        <meshPhysicalMaterial
          attach={`material-${HEADLIGHT}`}
          color={colors.lamp}
          emissive={colors.lamp}
          emissiveIntensity={0.06}
          metalness={0.3}
          roughness={0.12}
          clearcoat={1}
        />
        <meshPhysicalMaterial
          attach={`material-${TAILLIGHT}`}
          color={colors.tail}
          emissive={colors.tail}
          emissiveIntensity={0.35}
          roughness={0.15}
          clearcoat={1}
        />
        <meshStandardMaterial attach={`material-${TRIM}`} color={colors.trim} metalness={0.15} roughness={0.5} envMapIntensity={0.8} />
        <meshStandardMaterial attach={`material-${PLATE}`} color={colors.plate} metalness={0} roughness={0.55} />
      </mesh>

      {WHEEL_IDS.map((id) => (
        <WheelHotspot
          key={id}
          id={id}
          geometry={wheelGeometries[id]}
          tireGroup={TIRE}
          rimGroup={RIM}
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

      {/* Terra d'estudi fosc amb un reflex subtil de les caixes de llum; s'esvaeix a les vores */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
        <circleGeometry args={[3.2, 96]} />
        <meshStandardMaterial
          color={colors.floor}
          metalness={0}
          roughness={0.7}
          envMapIntensity={0.12}
          alphaMap={floorAlpha}
          transparent
          depthWrite={false}
        />
      </mesh>
      {/* Plataforma de diagnosi: anell fi */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <ringGeometry args={[1.774, 1.78, 128]} />
        <meshBasicMaterial color={colors.edge} transparent opacity={0.22} depthWrite={false} />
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
