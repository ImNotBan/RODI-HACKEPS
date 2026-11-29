import { Line, useGLTF } from '@react-three/drei'
import { useEffect, useMemo, type RefObject } from 'react'
import {
  Box3,
  Color,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Raycaster,
  Vector3,
  type Material,
  type Object3D,
} from 'three'
import { WHEEL_IDS, type WheelId } from '../../../lib/wheel-positions'
import type { VehicleViewerProps } from '../types'
import { CameraRig } from './CameraRig'
import { DamageMarker } from './DamageMarker'
import { WheelHotspot } from './WheelHotspot'
import { getSceneColors, type SceneColors } from './colors'
import { CAR_LENGTH, MODEL_URL, WHEEL_NODES } from './model'

type CarModelProps = Omit<VehicleViewerProps, 'className' | 'viewMode' | 'onViewModeChange' | 'onToggleViewMode'> & {
  reducedMotion: boolean
  /** Capa DOM fixa on es munten tots els <Html> (vegeu Scene.tsx). */
  portal: RefObject<HTMLElement>
}

/** Sense Draco (el descodificador es baixaria d'internet); meshopt va empaquetat amb l'app. */
useGLTF.preload(MODEL_URL, false, true)

interface PreparedCar {
  root: Object3D
  centers: Record<WheelId, Vector3>
  /** Materials de goma de cada roda (clonats): el tint de l'estat s'hi aplica roda a roda. */
  tires: Record<WheelId, MeshStandardMaterial[]>
  /** Nodes de roda (per fer-los girar en seleccionar-los). */
  nodes: Partial<Record<WheelId, Object3D>>
}

const isPaint = (name: string) => /^Paint|Panel Sides/.test(name)

/**
 * Prepara el model un sol cop: el centra a terra, l'escala a CAR_LENGTH, posa la pintura de
 * configurador (grafit metal·litzat amb vernís), neutralitza la placa (sense marques de tercers)
 * i localitza les quatre rodes pel nom del node.
 */
function prepare(source: Object3D, colors: SceneColors, library: Record<string, Material>): PreparedCar {
  const root = source.clone(true)
  root.updateMatrixWorld(true)
  const box = new Box3().setFromObject(root)
  const size = box.getSize(new Vector3())
  const center = box.getCenter(new Vector3())
  const scale = CAR_LENGTH / Math.max(size.x, size.z)
  root.scale.setScalar(scale)
  root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale)
  root.updateMatrixWorld(true)

  // Grafit fosc metal·litzat amb vernís: la més premium de les dues provades (vegeu el commit)
  const paint = new MeshPhysicalMaterial({
    color: new Color(colors.body),
    metalness: 0.78,
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.35,
  })
  // Pinces de fre en groc Rodi (l'única peça del cotxe amb el color de marca)
  const caliper = new MeshPhysicalMaterial({
    color: new Color(colors.rodi),
    metalness: 0.35,
    roughness: 0.32,
    clearcoat: 0.8,
    clearcoatRoughness: 0.1,
  })
  // Llantes metàl·liques fosques
  const rim = new MeshPhysicalMaterial({
    color: new Color(colors.rim),
    metalness: 1,
    roughness: 0.26,
    clearcoat: 0.5,
    envMapIntensity: 1.2,
  })
  const plate = new MeshStandardMaterial({ color: new Color(colors.plate), roughness: 0.6 })
  const swap = new Map<Material, Material>()

  root.traverse((obj) => {
    const mesh = obj as Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = false
    mesh.receiveShadow = false
    // Logotip de Khronos al volant: exclòs de la llicència CC-BY, s'amaga
    if (mesh.name === 'InteriorSteeringEmblem') mesh.visible = false
    const replace = (m: Material): Material => {
      if (isPaint(m.name)) return paint
      if (m.name === 'License') return plate
      if (m.name === 'Brake') return caliper
      if (/^Rim/.test(m.name)) return rim
      if (!swap.has(m)) {
        // Interior sobri: la variant grafit del mateix material (el model en porta tres)
        const graphite = /Carmine/.test(m.name) ? library[m.name.replace('Carmine', 'Graphite')] : undefined
        const own = (graphite ?? m).clone()
        const std = own as MeshStandardMaterial
        if ('envMapIntensity' in std) std.envMapIntensity = /Glass|Mirror/.test(m.name) ? 1.6 : 1.1
        // Textures emissives fora dels llums (poden portar logotips de Khronos): neutralitzades
        if (std.emissiveMap && !/light/i.test(m.name)) {
          std.emissiveMap = null
          std.emissive?.setRGB(0, 0, 0)
        }
        // Qualsevol tapisseria de color (vermell carmí) passa a grafit: cabina sòbria
        if (std.color && !/light|Signal/i.test(m.name)) {
          const hsl = { h: 0, s: 0, l: 0 }
          std.color.getHSL(hsl)
          if (hsl.s > 0.35 && (hsl.h < 0.05 || hsl.h > 0.9)) std.color.setHSL(0, 0, Math.min(hsl.l, 0.12))
          if (std.map && /Interior|Seat/.test(m.name)) std.color.setRGB(0.35, 0.35, 0.37)
        }
        swap.set(m, own)
      }
      return swap.get(m)!
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(replace) : replace(mesh.material)
  })

  const centers = {} as Record<WheelId, Vector3>
  const tires = {} as Record<WheelId, MeshStandardMaterial[]>
  const nodes: Partial<Record<WheelId, Object3D>> = {}
  for (const id of WHEEL_IDS) {
    const node = root.getObjectByName(WHEEL_NODES[id])
    if (node) {
      // Les davanteres del model vénen girades (direcció): rodes rectes, sense gir ni rodament
      node.quaternion.identity()
      node.updateMatrixWorld(true)
      nodes[id] = node
    }
    centers[id] = node ? node.getWorldPosition(new Vector3()) : new Vector3()
    tires[id] = []
    node?.traverse((obj) => {
      const mesh = obj as Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const own = mats.map((m) => {
        if (!/^Tire/.test(m.name)) return m
        const t = (m as MeshStandardMaterial).clone()
        t.roughness = Math.max(t.roughness, 0.86)
        t.emissive = new Color(0x000000)
        // Goma una mica més clara i relleu més marcat: el dibuix es veu
        t.color = new Color(colors.tire)
        t.normalScale?.setScalar(/tread/i.test(m.name) ? 2 : 1.4)
        tires[id].push(t)
        return t
      })
      mesh.material = Array.isArray(mesh.material) ? own : own[0]
    })
  }
  return { root, centers, tires, nodes }
}

/**
 * Turisme realista (glTF «Car Concept» de Khronos, CC-BY 4.0) amb materials de configurador.
 * Les rodes mantenen el color del seu estat (tint de la goma i filet), l'anell groc de selecció
 * i les etiquetes; la zona de toc i l'enfocament de càmera surten dels nodes de roda del model.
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
  const gltf = useGLTF(MODEL_URL, false, true)
  const car = useMemo(() => prepare(gltf.scene, colors, gltf.materials), [gltf.scene, gltf.materials, colors])
  useEffect(
    () => () => {
      car.root.traverse((obj) => {
        const mesh = obj as Mesh
        if (!mesh.isMesh) return
        ;(Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => m.dispose())
      })
    },
    [car],
  )

  /**
   * Marcador → punt de la carrosseria: (x, y) de la vista superior (0–1) es converteix en
   * (X, Z) i es llança un raig cap avall per trobar la superfície.
   * (x, y) ve de lib/damage-zones.ts; la taxonomia definitiva de zones està pendent (Q-09).
   */
  const markerPositions = useMemo(() => {
    const ray = new Raycaster()
    const box = new Box3().setFromObject(car.root)
    const size = box.getSize(new Vector3())
    const center = box.getCenter(new Vector3())
    return Object.fromEntries(
      damages.map((d) => {
        const x = center.x + (0.5 - d.x) * size.x * 0.8
        const z = center.z + (0.5 - d.y) * size.z * 0.9
        ray.set(new Vector3(x, box.max.y + 1, z), new Vector3(0, -1, 0))
        const hit = ray.intersectObject(car.root, true)[0]
        const y = hit ? hit.point.y + 0.05 : center.y
        return [d.id, new Vector3(x, y, z)]
      }),
    ) as Record<string, Vector3>
  }, [damages, car])

  const focus = selectedWheel ? car.centers[selectedWheel] : null

  const orbitPoints = useMemo(() => {
    const pts: [number, number, number][] = []
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2
      pts.push([Math.cos(a) * 1.65, 0.01, Math.sin(a) * 2.05])
    }
    return pts
  }, [])

  return (
    <group>
      <primitive object={car.root} />

      {WHEEL_IDS.map((id) => (
        <WheelHotspot
          key={id}
          id={id}
          position={car.centers[id]}
          tireMaterials={car.tires[id]}
          node={car.nodes[id]}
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

      {/* Guia de la volta de 360°: comença al davant dret (DD), on acaba l'última roda */}
      {showOrbit && (
        <>
          <Line points={orbitPoints} color={colors.edge} lineWidth={1.2} dashed dashSize={0.12} gapSize={0.1} />
          <mesh position={[-1.65 * Math.cos(0.5), 0.05, 2.05 * Math.sin(0.5)]}>
            <sphereGeometry args={[0.06, 16, 16]} />
            <meshBasicMaterial color={colors.edge} />
          </mesh>
        </>
      )}

      <CameraRig focus={focus} reducedMotion={reducedMotion} />
    </group>
  )
}
