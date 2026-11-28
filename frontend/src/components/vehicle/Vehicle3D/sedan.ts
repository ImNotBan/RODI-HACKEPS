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
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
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
  /** Plàstic negre brillant: passos de roda, xassís, faldons, pilar B, línies de porta i entrades d'aire. */
  trim: BufferGeometry
  /** Alumini satinat: filet de les finestres i manetes. */
  chrome: BufferGeometry
  /** Unió de carrosseria i habitacle, per col·locar els marcadors de danys (raycast). */
  hull: BufferGeometry
}

/** Caixa centrada a (x, y, z), amb segments en alçada perquè sculpt() la pugui corbar. */
function box(w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry {
  const g = new BoxGeometry(w, h, d, 1, 6, 1)
  g.translate(x, y, z)
  return g
}

const BODY_HALF = 0.49
const CABIN_HALF = 0.4

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/**
 * Dona forma de cotxe a les peces extrudides (que surten com un bloc): el morro i la cua
 * s'estrenyen en planta, la línia d'espatlles s'arrodoneix cap endins i els vidres cauen cap
 * al centre (tumblehome). S'aplica a totes les peces de carrosseria perquè encaixin.
 */
function sculpt(g: BufferGeometry): BufferGeometry {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const z = p.getZ(i)
    const end = Math.max(0, Math.abs(z) - 0.5)
    let k = 1 - 0.2 * end * end
    k *= 1 - 0.06 * clamp01((y - 0.34) / 0.26)
    k *= 1 - 0.22 * clamp01((y - 0.6) / 0.28)
    p.setX(i, p.getX(i) * k)
  }
  p.needsUpdate = true
  return g
}

/** Normals suaus a les superfícies corbes i arestes vives on hi ha un plec (reflexos nets). */
const smooth = (g: BufferGeometry) => toCreasedNormals(g, Math.PI / 5)

export function buildSedan(): SedanGeometry {
  const body = lowerBody()
  const roof = extrudeProfile(roofShape(), 0.8, 0.012, 0.03, 3)
  // Retrovisors: carcassa pintada sobre un peu negre
  const mirrors = [1, -1].map((side) => box(0.06, 0.04, 0.085, side * 0.478, 0.628, 0.37))
  ;[body, roof].forEach(sculpt)
  const paint = smooth(mergeGeometries([body, roof, ...mirrors].map(nonIndexed))!)
  const glass = smooth(sculpt(extrudeProfile(cabinShape(), CABIN_HALF * 2, 0.035, 0.05, 5)))

  const trimParts: BufferGeometry[] = []
  // Passos de roda: semicilindre fosc dins de cada arc perquè no es vegi a través del cotxe
  for (const axle of [AXLE_FRONT, AXLE_REAR]) {
    const well = new CylinderGeometry(ARCH - 0.008, ARCH - 0.008, BODY_HALF * 2 - 0.03, 40, 1, true, 0, Math.PI)
    well.rotateZ(Math.PI / 2)
    well.translate(0, WHEEL_RADIUS, axle)
    trimParts.push(well)
  }
  // Xassís: tapa el buit entre les rodes i sota el cotxe (ombra a la vista lateral)
  trimParts.push(box(0.66, 0.2, 2.34, 0, 0.19, 0.01))
  // Faldons laterals entre els passos de roda
  const sillLength = AXLE_FRONT - ARCH - (AXLE_REAR + ARCH) - 0.02
  const sillZ = (AXLE_FRONT - ARCH + AXLE_REAR + ARCH) / 2
  for (const side of [1, -1]) trimParts.push(box(0.03, 0.045, sillLength, side * (BODY_HALF - 0.012), 0.178, sillZ))
  // Pilar B (negre brillant) i peus dels retrovisors
  trimParts.push(box(CABIN_HALF * 2 + 0.014, 0.27, 0.05, 0, 0.705, -0.2))
  for (const side of [1, -1]) trimParts.push(box(0.03, 0.03, 0.04, side * 0.45, 0.605, 0.37))
  // Línies de porta: talls foscos molt fins al lateral
  for (const z of [0.36, -0.2]) trimParts.push(box(BODY_HALF * 2 + 0.002, 0.24, 0.005, 0, 0.36, z))
  trimParts.push(box(BODY_HALF * 2 + 0.002, 0.005, 0.98, 0, 0.24, 0.01))
  // Entrada d'aire inferior i difusor posterior
  trimParts.push(box(0.62, 0.055, 0.04, 0, 0.215, 1.3))
  trimParts.push(box(0.7, 0.05, 0.04, 0, 0.215, -1.31))
  const trim = sculpt(mergeGeometries(trimParts.map(nonIndexed))!)

  // Filet d'alumini a la base de les finestres i manetes de les portes
  const chromeParts: BufferGeometry[] = [box(CABIN_HALF * 2 + 0.012, 0.01, 1.3, 0, 0.598, -0.27)]
  for (const side of [1, -1]) {
    for (const z of [0.1, -0.44]) chromeParts.push(box(0.012, 0.014, 0.09, side * (BODY_HALF + 0.002), 0.5, z))
  }
  const chrome = sculpt(mergeGeometries(chromeParts.map(nonIndexed))!)

  const hull = mergeGeometries([body, glass].map(nonIndexed))!
  ;[body, roof, ...mirrors, ...trimParts, ...chromeParts].forEach((g) => g.dispose())
  return { paint, glass, trim, chrome, hull }
}

type V3 = [number, number, number]

/** Peces petites: fars, pilot posterior continu, reixeta, matrícules. Posicions en coordenades del món. */
export const DETAILS = {
  headlights: [1, -1].map((side) => ({ position: [side * 0.25, 0.428, 1.292] as V3, size: [0.25, 0.024, 0.06] as V3 })),
  taillight: { position: [0, 0.49, -1.312] as V3, size: [0.74, 0.03, 0.04] as V3 },
  grille: { position: [0, 0.262, 1.333] as V3, size: [0.52, 0.07, 0.04] as V3 },
  plates: [
    { position: [0, 0.335, 1.346] as V3, size: [0.24, 0.055, 0.01] as V3 },
    { position: [0, 0.36, -1.346] as V3, size: [0.24, 0.055, 0.01] as V3 },
  ],
}

/**
 * Roda (pneumàtic + llanta + disc de fre) centrada a l'origen, amb l'eix en X i la cara exterior
 * cap a `side` (+1 esquerra, −1 dreta). Grups de material: 0 goma, 1 llanta, 2 fre.
 */
export function buildWheel(side: 1 | -1): BufferGeometry {
  const r = WHEEL_RADIUS
  const w = WHEEL_WIDTH / 2
  const rimR = r * 0.66
  // Pneumàtic: perfil girat amb flanc bombat i espatlles arrodonides (volum de goma)
  const profile = [
    [rimR * 0.98, -w * 0.86],
    [rimR * 1.04, -w * 0.97],
    [r * 0.8, -w * 1.02],
    [r * 0.9, -w * 0.98],
    [r * 0.965, -w * 0.86],
    [r * 0.995, -w * 0.66],
    [r, -w * 0.3],
    [r, w * 0.3],
    [r * 0.995, w * 0.66],
    [r * 0.965, w * 0.86],
    [r * 0.9, w * 0.98],
    [r * 0.8, w * 1.02],
    [rimR * 1.04, w * 0.97],
    [rimR * 0.98, w * 0.86],
  ].map(([a, b]) => new Vector2(a, b))
  const tire = new LatheGeometry(profile, 64)
  tire.rotateZ(Math.PI / 2)

  // Llanta: disc enfonsat, ribet exterior, cinc radis dobles i botó central
  const parts: BufferGeometry[] = []
  const disc = new CylinderGeometry(rimR, rimR, 0.012, 48)
  disc.rotateZ(Math.PI / 2)
  disc.translate(side * w * 0.2, 0, 0)
  parts.push(disc)
  const lip = new CylinderGeometry(rimR * 1.01, rimR * 0.95, 0.024, 56, 1, true)
  lip.rotateZ(Math.PI / 2)
  lip.translate(side * w * 0.78, 0, 0)
  parts.push(lip)
  for (let i = 0; i < 10; i++) {
    const a = Math.floor(i / 2) * ((Math.PI * 2) / 5) + (i % 2 ? 0.1 : -0.1)
    const spoke = new BoxGeometry(0.016, rimR * 0.86, 0.018)
    spoke.translate(0, rimR * 0.47, 0)
    spoke.rotateX(a)
    spoke.translate(side * w * 0.62, 0, 0)
    parts.push(spoke)
  }
  const hub = new CylinderGeometry(r * 0.13, r * 0.16, 0.024, 24)
  hub.rotateZ(Math.PI / 2)
  hub.translate(side * w * 0.72, 0, 0)
  parts.push(hub)
  const rim = mergeGeometries(parts.map(nonIndexed))!

  // Disc de fre i pinça, darrere dels radis
  const brakeParts: BufferGeometry[] = []
  const rotor = new CylinderGeometry(rimR * 0.82, rimR * 0.82, 0.014, 40)
  rotor.rotateZ(Math.PI / 2)
  rotor.translate(side * w * 0.38, 0, 0)
  brakeParts.push(rotor)
  const caliper = new BoxGeometry(0.03, rimR * 0.42, 0.05)
  caliper.translate(side * w * 0.46, rimR * 0.5, -rimR * 0.36)
  brakeParts.push(caliper)
  const brake = mergeGeometries(brakeParts.map(nonIndexed))!

  const merged = mergeGeometries([nonIndexed(tire), rim, brake], true)!
  ;[tire, rim, brake, ...parts, ...brakeParts].forEach((g) => g.dispose())
  return merged
}
