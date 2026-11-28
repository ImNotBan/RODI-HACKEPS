/**
 * Turisme genèric (berlina) generat per codi: sense marca, sense logotips i sense llicència de
 * tercers. Proporcions d'una berlina mitjana real (≈ 4,7 × 1,85 × 1,45 m) a escala 0,55.
 * Eixos: Y amunt, davant a +Z, esquerra del cotxe a +X. Origen a terra, centrat.
 *
 * La carrosseria és un perfil lateral extrudit amb bisell (arestes arrodonides) i passos de roda
 * retallats; l'habitacle és un segon perfil més estret (vidre) amb el sostre pintat a sobre.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Shape,
  Vector2,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { WHEEL_RADIUS, WHEEL_WIDTH } from './model'

const nonIndexed = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g)

/** Extrudeix un perfil lateral (x del perfil = Z del món) en amplada i el centra a X = 0. */
function extrudeProfile(shape: Shape, width: number, bevel: number, bevelThickness: number, segments = 6): BufferGeometry {
  const g = new ExtrudeGeometry(shape, {
    depth: width - 2 * bevelThickness,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness,
    bevelSegments: segments,
    curveSegments: 28,
  })
  g.rotateY(-Math.PI / 2)
  g.computeBoundingBox()
  const box = g.boundingBox!
  g.translate(-(box.min.x + box.max.x) / 2, 0, 0)
  g.computeVertexNormals()
  return g
}

const ARCH = 0.265
export const AXLE_FRONT = 0.8
export const AXLE_REAR = -0.78

/** Carrosseria inferior: para-xocs, portes, capó i maleter. */
function lowerBody(): BufferGeometry {
  const s = new Shape()
  const sill = 0.16
  const hub = WHEEL_RADIUS
  s.moveTo(-1.2, sill)
  s.lineTo(AXLE_REAR - ARCH, sill)
  s.lineTo(AXLE_REAR - ARCH, hub)
  s.absarc(AXLE_REAR, hub, ARCH, Math.PI, 0, true)
  s.lineTo(AXLE_REAR + ARCH, sill)
  s.lineTo(AXLE_FRONT - ARCH, sill)
  s.lineTo(AXLE_FRONT - ARCH, hub)
  s.absarc(AXLE_FRONT, hub, ARCH, Math.PI, 0, true)
  s.lineTo(AXLE_FRONT + ARCH, sill)
  s.lineTo(1.2, 0.17)
  // Morro: para-xocs i línia dels fars
  s.quadraticCurveTo(1.3, 0.19, 1.29, 0.31)
  s.quadraticCurveTo(1.28, 0.45, 1.17, 0.48)
  // Capó fins a la base del parabrisa
  s.quadraticCurveTo(0.8, 0.545, 0.42, 0.58)
  // Línia de cintura i maleter
  s.lineTo(-0.72, 0.6)
  s.quadraticCurveTo(-1.06, 0.61, -1.21, 0.56)
  // Cua
  s.quadraticCurveTo(-1.29, 0.52, -1.29, 0.34)
  s.quadraticCurveTo(-1.29, 0.18, -1.2, sill)
  return extrudeProfile(s, 0.98, 0.05, 0.07)
}

/** Perfil de l'habitacle (parabrisa, sostre i lluneta). */
function cabinShape(): Shape {
  const s = new Shape()
  s.moveTo(0.46, 0.55)
  s.quadraticCurveTo(0.24, 0.73, 0.04, 0.83)
  s.quadraticCurveTo(-0.3, 0.885, -0.62, 0.835)
  s.quadraticCurveTo(-0.86, 0.73, -1.0, 0.58)
  s.lineTo(-1.0, 0.55)
  s.lineTo(0.46, 0.55)
  return s
}

/** Sostre pintat: franja sobre el vidre de l'habitacle. */
function roofShape(): Shape {
  const pts = [
    new Vector2(0.07, 0.83),
    new Vector2(-0.3, 0.882),
    new Vector2(-0.58, 0.845),
  ]
  const s = new Shape()
  s.moveTo(pts[0].x, pts[0].y)
  s.quadraticCurveTo(pts[1].x, pts[1].y, pts[2].x, pts[2].y)
  s.lineTo(pts[2].x + 0.01, pts[2].y - 0.02)
  s.quadraticCurveTo(-0.3, 0.862, pts[0].x - 0.01, pts[0].y - 0.02)
  s.lineTo(pts[0].x, pts[0].y)
  return s
}

export interface SedanGeometry {
  paint: BufferGeometry
  glass: BufferGeometry
  /** Unió de carrosseria i habitacle, per col·locar els marcadors de danys (raycast). */
  hull: BufferGeometry
}

export function buildSedan(): SedanGeometry {
  const body = lowerBody()
  const roof = extrudeProfile(roofShape(), 0.8, 0.012, 0.03, 3)
  // Retrovisors
  const mirrors = [1, -1].map((side) => {
    const m = new BoxGeometry(0.07, 0.045, 0.1)
    m.translate(side * 0.5, 0.61, 0.38)
    return m
  })
  const paint = mergeGeometries([body, roof, ...mirrors].map(nonIndexed))!
  const glass = extrudeProfile(cabinShape(), 0.8, 0.035, 0.05, 5)
  const hull = mergeGeometries([body, glass].map(nonIndexed))!
  ;[body, roof, ...mirrors].forEach((g) => g.dispose())
  return { paint, glass, hull }
}

type V3 = [number, number, number]

/** Peces petites: fars, pilot posterior continu, reixeta, matrícules. Posicions en coordenades del món. */
export const DETAILS = {
  headlights: [1, -1].map((side) => ({ position: [side * 0.29, 0.43, 1.275] as V3, size: [0.28, 0.04, 0.06] as V3 })),
  taillight: { position: [0, 0.49, -1.31] as V3, size: [0.84, 0.03, 0.04] as V3 },
  grille: { position: [0, 0.255, 1.315] as V3, size: [0.6, 0.085, 0.04] as V3 },
  plates: [
    { position: [0, 0.335, 1.33] as V3, size: [0.24, 0.055, 0.01] as V3 },
    { position: [0, 0.36, -1.33] as V3, size: [0.24, 0.055, 0.01] as V3 },
  ],
}

/**
 * Roda (pneumàtic + llanta) centrada a l'origen, amb l'eix en X i la cara exterior cap a
 * `side` (+1 esquerra, −1 dreta). Grups de material: 0 goma, 1 llanta.
 */
export function buildWheel(side: 1 | -1): BufferGeometry {
  const r = WHEEL_RADIUS
  const w = WHEEL_WIDTH / 2
  const rimR = r * 0.68
  // Pneumàtic: perfil girat (espatlles arrodonides)
  const profile = [
    [rimR, -w * 0.92],
    [r * 0.86, -w],
    [r * 0.96, -w * 0.9],
    [r, -w * 0.6],
    [r, w * 0.6],
    [r * 0.96, w * 0.9],
    [r * 0.86, w],
    [rimR, w * 0.92],
  ].map(([a, b]) => new Vector2(a, b))
  const tire = new LatheGeometry(profile, 48)
  tire.rotateZ(Math.PI / 2)

  // Llanta: disc enfonsat, cinc radis dobles i botó central
  const parts: BufferGeometry[] = []
  const disc = new CylinderGeometry(rimR, rimR, 0.012, 48)
  disc.rotateZ(Math.PI / 2)
  disc.translate(side * w * 0.35, 0, 0)
  parts.push(disc)
  const lip = new CylinderGeometry(rimR, rimR * 0.94, 0.02, 48, 1, true)
  lip.rotateZ(Math.PI / 2)
  lip.translate(side * w * 0.75, 0, 0)
  parts.push(lip)
  for (let i = 0; i < 10; i++) {
    const a = Math.floor(i / 2) * ((Math.PI * 2) / 5) + (i % 2 ? 0.11 : -0.11)
    const spoke = new BoxGeometry(0.014, rimR * 0.82, 0.016)
    spoke.translate(0, rimR * 0.45, 0)
    spoke.rotateX(a)
    spoke.translate(side * w * 0.62, 0, 0)
    parts.push(spoke)
  }
  const hub = new CylinderGeometry(r * 0.14, r * 0.16, 0.02, 24)
  hub.rotateZ(Math.PI / 2)
  hub.translate(side * w * 0.7, 0, 0)
  parts.push(hub)

  const rim = mergeGeometries(parts.map(nonIndexed))!
  const merged = mergeGeometries([nonIndexed(tire), rim], true)!
  ;[tire, rim, ...parts].forEach((g) => g.dispose())
  return merged
}
