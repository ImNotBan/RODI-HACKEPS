/**
 * Detecció en directe de si el pneumàtic sencer encaixa amb la guia del flanc (FR-04).
 *
 * El visor analitza una còpia petita del marc 3:4 (la mateixa part que serà la foto). Per a
 * cada direcció des del centre de la guia busca la vora més marcada a prop del cercle: on
 * la goma fosca es troba amb el fons. Si prou direccions troben una vora i aquests punts
 * formen un cercle amb el centre i la mida de la guia, el pneumàtic està alineat.
 *
 * Tot passa al mòbil: cap fotograma surt del dispositiu ni es desa.
 */

/**
 * Guia del flanc en unitats del viewBox 300 × 400 (vegeu CaptureGuide).
 * La llanta i el text segueixen la proporció d'un 205/55 R16: llanta de 406 mm dins d'un
 * pneumàtic de 632 mm (0,64). Només són orientatius; l'alineació mira la vora exterior.
 */
export const TIRE_GUIDE = {
  cx: 150,
  cy: 200,
  outerR: 132,
  rimR: 85,
  textR: 110,
} as const

/** Mida de la còpia analitzada: la meitat del viewBox, prou per a la vora i molt barata. */
export const ALIGNMENT_FRAME = { width: 150, height: 200 } as const

export interface GrayFrame {
  /** Un byte per píxel (0 negre, 255 blanc), fila a fila. */
  data: Uint8Array
  width: number
  height: number
}

export interface GuideCircle {
  cx: number
  cy: number
  r: number
}

export interface AlignmentResult {
  aligned: boolean
  /** Fracció de direccions amb una vora que encaixa amb el cercle trobat. */
  coverage: number
  /** Radi trobat / radi de la guia; null si no s'ha trobat cap cercle. */
  radiusRatio: number | null
  /** Distància entre centres, en fracció del radi de la guia; null si no hi ha cercle. */
  centerOffset: number | null
}

const RAYS = 64
/**
 * Sector de dalt que no es mira (graus SVG, 270 = amunt): el pas de roda hi queda sempre i,
 * com que és tan fosc com la goma, la vora que s'hi veu és la del pas, no la del pneumàtic.
 */
const TOP_SECTOR = { from: 200, to: 340 }
/** Finestra de cerca al voltant del radi de la guia. */
const SEARCH_MIN = 0.82
const SEARCH_MAX = 1.18
/** Diferència de gris mínima entre 2 px a cada banda per comptar com a vora. */
const MIN_EDGE = 28
const GRADIENT_SPAN = 2
/** Un punt és del cercle si se n'allunya menys d'aquesta fracció del radi. */
const INLIER_TOLERANCE = 0.04
/**
 * Al cotxe, el pas de roda (tan fosc com la goma) amaga sovint la meitat de dalt i el terra
 * una part de baix: n'hi ha prou que es vegi uns 130° de vora.
 */
export const MIN_COVERAGE = 0.35
const MIN_ARC_DEGREES = 110
export const MAX_RADIUS_ERROR = 0.08
export const MAX_CENTER_OFFSET = 0.08
/** Cercles candidats: prou a prop de la guia perquè el pas de roda no en sigui un. */
const CANDIDATE_RADIUS_ERROR = 0.1
const CANDIDATE_CENTER_OFFSET = 0.1
const RANSAC_ITERATIONS = 150

const NOT_ALIGNED: AlignmentResult = { aligned: false, coverage: 0, radiusRatio: null, centerOffset: null }

/** Escala de grisos (luma) d'una imatge RGBA de canvas. */
export function grayFromRgba(rgba: Uint8ClampedArray, width: number, height: number): GrayFrame {
  const data = new Uint8Array(width * height)
  for (let i = 0, p = 0; i < data.length; i += 1, p += 4) {
    data[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8
  }
  return { data, width, height }
}

/** Suavitzat 3 × 3 perquè el soroll de la càmera i la textura de la goma no semblin vores. */
function boxBlur(frame: GrayFrame): Float32Array {
  const { data, width, height } = frame
  const out = new Float32Array(width * height)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0
      let count = 0
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = y + dy
        if (yy < 0 || yy >= height) continue
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx
          if (xx < 0 || xx >= width) continue
          sum += data[yy * width + xx]
          count += 1
        }
      }
      out[y * width + x] = sum / count
    }
  }
  return out
}

/** Cercle per mínims quadrats (mètode de Kåsa); null si els punts no en defineixen cap. */
function fitCircle(xs: number[], ys: number[]): GuideCircle | null {
  const n = xs.length
  if (n < 3) return null
  let sx = 0
  let sy = 0
  for (let i = 0; i < n; i += 1) {
    sx += xs[i]
    sy += ys[i]
  }
  const mx = sx / n
  const my = sy / n
  let suu = 0
  let svv = 0
  let suv = 0
  let suuu = 0
  let svvv = 0
  let suvv = 0
  let svuu = 0
  for (let i = 0; i < n; i += 1) {
    const u = xs[i] - mx
    const v = ys[i] - my
    suu += u * u
    svv += v * v
    suv += u * v
    suuu += u * u * u
    svvv += v * v * v
    suvv += u * v * v
    svuu += v * u * u
  }
  const det = suu * svv - suv * suv
  if (Math.abs(det) < 1e-9) return null
  const b1 = (suuu + suvv) / 2
  const b2 = (svvv + svuu) / 2
  const uc = (b1 * svv - b2 * suv) / det
  const vc = (b2 * suu - b1 * suv) / det
  const r = Math.sqrt(uc * uc + vc * vc + (suu + svv) / n)
  return { cx: uc + mx, cy: vc + my, r }
}

/** Cercle que passa per tres punts; null si són gairebé en línia. */
function circleThrough(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): GuideCircle | null {
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
  if (Math.abs(d) < 1e-6) return null
  const a2 = ax * ax + ay * ay
  const b2 = bx * bx + by * by
  const c2 = cx * cx + cy * cy
  const ux = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d
  const uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d
  return { cx: ux, cy: uy, r: Math.hypot(ax - ux, ay - uy) }
}

function inliersOf(xs: number[], ys: number[], circle: GuideCircle, tolerance: number): number[] {
  const keep: number[] = []
  for (let i = 0; i < xs.length; i += 1) {
    if (Math.abs(Math.hypot(xs[i] - circle.cx, ys[i] - circle.cy) - circle.r) <= tolerance) keep.push(i)
  }
  return keep
}

/** Graus de circumferència coberts pels punts (360 menys el buit més gran entre punts). */
function arcSpanDegrees(angles: number[]): number {
  if (angles.length < 2) return 0
  const sorted = [...angles].sort((a, b) => a - b)
  let largestGap = 360 - sorted[sorted.length - 1] + sorted[0]
  for (let i = 1; i < sorted.length; i += 1) largestGap = Math.max(largestGap, sorted[i] - sorted[i - 1])
  return 360 - largestGap
}

/**
 * Mira si la vora exterior del pneumàtic coincideix amb el cercle de la guia.
 * `guide` és en píxels de `frame`.
 */
export function measureTireAlignment(frame: GrayFrame, guide: GuideCircle): AlignmentResult {
  const { width, height } = frame
  if (width === 0 || height === 0 || !(guide.r > 0)) return NOT_ALIGNED
  const blurred = boxBlur(frame)
  const at = (x: number, y: number) => blurred[Math.round(y) * width + Math.round(x)]
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x <= width - 1 && y <= height - 1

  const xs: number[] = []
  const ys: number[] = []
  const angles: number[] = []
  const rMin = guide.r * SEARCH_MIN
  const rMax = guide.r * SEARCH_MAX
  for (let ray = 0; ray < RAYS; ray += 1) {
    const degrees = (ray / RAYS) * 360
    if (degrees > TOP_SECTOR.from && degrees < TOP_SECTOR.to) continue
    const angle = (degrees * Math.PI) / 180
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    let best = MIN_EDGE
    let bestR = -1
    for (let r = rMin; r <= rMax; r += 1) {
      const xa = guide.cx + (r - GRADIENT_SPAN) * cos
      const ya = guide.cy + (r - GRADIENT_SPAN) * sin
      const xb = guide.cx + (r + GRADIENT_SPAN) * cos
      const yb = guide.cy + (r + GRADIENT_SPAN) * sin
      if (!inside(xa, ya) || !inside(xb, yb)) continue
      const strength = Math.abs(at(xb, yb) - at(xa, ya))
      if (strength > best) {
        best = strength
        bestR = r
      }
    }
    if (bestR > 0) {
      xs.push(guide.cx + bestR * cos)
      ys.push(guide.cy + bestR * sin)
      angles.push(degrees)
    }
  }
  if (xs.length < RAYS * MIN_COVERAGE) return { ...NOT_ALIGNED, coverage: xs.length / RAYS }

  // RANSAC determinista: el cercle prop de la guia que reuneix més vores. Així una part
  // tapada (pas de roda, terra, una mà) no estira el cercle cap a fora.
  const tolerance = guide.r * INLIER_TOLERANCE
  let best: number[] = []
  let seed = 12345
  const pick = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    // Els bits alts: els baixos d'aquest generador es repeteixen amb un període curt.
    return Math.floor((seed / 2 ** 32) * xs.length)
  }
  for (let iteration = 0; iteration < RANSAC_ITERATIONS; iteration += 1) {
    const a = pick()
    const b = pick()
    const c = pick()
    if (a === b || b === c || a === c) continue
    const candidate = circleThrough(xs[a], ys[a], xs[b], ys[b], xs[c], ys[c])
    if (
      !candidate ||
      Math.abs(candidate.r / guide.r - 1) > CANDIDATE_RADIUS_ERROR ||
      Math.hypot(candidate.cx - guide.cx, candidate.cy - guide.cy) > guide.r * CANDIDATE_CENTER_OFFSET
    ) {
      continue
    }
    const inliers = inliersOf(xs, ys, candidate, tolerance)
    if (inliers.length > best.length) best = inliers
  }
  const circle = fitCircle(
    best.map((i) => xs[i]),
    best.map((i) => ys[i]),
  )
  if (!circle) return NOT_ALIGNED

  const inliers = inliersOf(xs, ys, circle, tolerance)
  const coverage = inliers.length / RAYS
  const radiusRatio = circle.r / guide.r
  const centerOffset = Math.hypot(circle.cx - guide.cx, circle.cy - guide.cy) / guide.r
  return {
    aligned:
      coverage >= MIN_COVERAGE &&
      arcSpanDegrees(inliers.map((i) => angles[i])) >= MIN_ARC_DEGREES &&
      Math.abs(radiusRatio - 1) <= MAX_RADIUS_ERROR &&
      centerOffset <= MAX_CENTER_OFFSET,
    coverage,
    radiusRatio,
    centerOffset,
  }
}

/** La guia del flanc en píxels d'una còpia del marc de mida width × height. */
export function tireGuideInFrame(width: number, height: number): GuideCircle {
  const scaleX = width / 300
  const scaleY = height / 400
  return {
    cx: TIRE_GUIDE.cx * scaleX,
    cy: TIRE_GUIDE.cy * scaleY,
    r: TIRE_GUIDE.outerR * Math.min(scaleX, scaleY),
  }
}

/**
 * Evita que el color parpellegi: cal encertar `onAfter` cops seguits per posar-se verd i
 * fallar `offAfter` cops seguits per tornar a blanc.
 */
export function nextAlignmentState(
  state: { aligned: boolean; streak: number },
  hit: boolean,
  { onAfter = 2, offAfter = 3 }: { onAfter?: number; offAfter?: number } = {},
): { aligned: boolean; streak: number } {
  if (hit === state.aligned) return { aligned: state.aligned, streak: 0 }
  const streak = state.streak + 1
  const needed = state.aligned ? offAfter : onAfter
  return streak >= needed ? { aligned: hit, streak: 0 } : { aligned: state.aligned, streak }
}
