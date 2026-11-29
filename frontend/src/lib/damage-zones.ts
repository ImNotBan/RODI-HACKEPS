/**
 * Zona i tipus d'un dany a partir del que retorna l'API (DamageResult.location / damage_type).
 *
 * El contracte els defineix com a text lliure. El mock fa servir claus (`front_bumper`), però
 * l'anàlisi real amb Gemini retorna frases en català («Para-xocs davanter», «porta del darrere
 * dreta», «rascada de llanta»). Aquí es reconeixen totes dues formes per poder posar el marcador
 * al cotxe 2D/3D. Si el text no permet situar el dany (p. ex. «Front wheel», sense costat), no hi ha
 * marcador: es mostra a la llista com a «costat no indicat», amb el nom de la peça en català.
 *
 * PROVISIONAL fins que hi hagi una taxonomia de zones acordada (Q-09).
 * Les coordenades són fraccions del vehicle vist des de dalt: x 0 = esquerra, y 0 = davant.
 */

export interface DamageZone {
  key: string
  label: string
  x: number
  y: number
}

type Side = 'left' | 'right'
type Axis = 'front' | 'rear'

const ZONES: Record<string, Omit<DamageZone, 'key'>> = {
  front_bumper: { label: 'Para-xocs davanter', x: 0.5, y: 0.04 },
  hood: { label: 'Capó', x: 0.5, y: 0.2 },
  windshield: { label: 'Parabrisa', x: 0.5, y: 0.31 },
  front_left_fender: { label: 'Aleta davantera esquerra', x: 0.12, y: 0.22 },
  front_right_fender: { label: 'Aleta davantera dreta', x: 0.88, y: 0.22 },
  front_left_wheel: { label: 'Roda davantera esquerra', x: 0.08, y: 0.24 },
  front_right_wheel: { label: 'Roda davantera dreta', x: 0.92, y: 0.24 },
  left_mirror: { label: 'Retrovisor esquerre', x: 0.06, y: 0.33 },
  right_mirror: { label: 'Retrovisor dret', x: 0.94, y: 0.33 },
  front_left_door: { label: 'Porta davantera esquerra', x: 0.1, y: 0.42 },
  front_right_door: { label: 'Porta davantera dreta', x: 0.9, y: 0.42 },
  left_side: { label: 'Lateral esquerre', x: 0.08, y: 0.5 },
  right_side: { label: 'Lateral dret', x: 0.92, y: 0.5 },
  roof: { label: 'Sostre', x: 0.5, y: 0.5 },
  rear_left_door: { label: 'Porta posterior esquerra', x: 0.1, y: 0.6 },
  rear_right_door: { label: 'Porta posterior dreta', x: 0.9, y: 0.6 },
  rear_window: { label: 'Lluna posterior', x: 0.5, y: 0.74 },
  rear_left_fender: { label: 'Aleta posterior esquerra', x: 0.12, y: 0.8 },
  rear_right_fender: { label: 'Aleta posterior dreta', x: 0.88, y: 0.8 },
  rear_left_wheel: { label: 'Roda posterior esquerra', x: 0.08, y: 0.78 },
  rear_right_wheel: { label: 'Roda posterior dreta', x: 0.92, y: 0.78 },
  trunk: { label: 'Maleter', x: 0.5, y: 0.86 },
  rear_bumper: { label: 'Para-xocs posterior', x: 0.5, y: 0.96 },
  front_left_light: { label: 'Far esquerre', x: 0.24, y: 0.05 },
  front_right_light: { label: 'Far dret', x: 0.76, y: 0.05 },
  rear_left_light: { label: 'Pilot posterior esquerre', x: 0.24, y: 0.95 },
  rear_right_light: { label: 'Pilot posterior dret', x: 0.76, y: 0.95 },
}

/** Minúscules, sense accents i amb espais en lloc de guions: «Para-xocs Davanter» → «para xocs davanter». */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[_\-·.,;:()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const has = (text: string, pattern: RegExp) => pattern.test(text)

const LEFT = /\b(esquerr\w*|left|izquierd\w*)\b/
const RIGHT = /\b(dret|dreta|drets|dretes|right|derech\w*)\b/
const FRONT = /\b(davant\w*|frontal\w*|front|delanter\w*|anterior\w*)\b/
const REAR = /\b(darrere|darrera|posterior\w*|rear|back|trase\w*)\b/

const side = (text: string): Side | null => (has(text, LEFT) ? 'left' : has(text, RIGHT) ? 'right' : null)
const axis = (text: string): Axis | null => (has(text, REAR) ? 'rear' : has(text, FRONT) ? 'front' : null)

const axisWord = (a: Axis | null, fem: boolean) =>
  a === 'front' ? (fem ? ' davantera' : ' davanter') : a === 'rear' ? (fem ? ' posterior' : ' posterior') : ''

interface Part {
  pattern: RegExp
  /** Clau de ZONES amb el costat i l'eix que s'han llegit, o null si no n'hi ha prou per situar-lo. */
  zone: (s: Side | null, a: Axis | null) => string | null
  /** Nom de la peça en català quan no es pot situar (sense costat): «Roda davantera». */
  name: (a: Axis | null) => string
}

/** Peces reconegudes, en ordre: les més específiques primer («porta del maleter» és maleter, no porta). */
const PARTS: Part[] = [
  { pattern: /\b(retrovisor\w*|mirall\w*|mirror\w*|espejo\w*)\b/, zone: (s) => (s ? `${s}_mirror` : null), name: () => 'Retrovisor' },
  {
    pattern: /\b(llanta|llantes|roda|rodes|rim|rims|wheel\w*|tyre\w*|tire\w*|pneumatic\w*|neumatic\w*|tapacub\w*)\b/,
    zone: (s, a) => (s ? `${a ?? 'front'}_${s}_wheel` : null),
    name: (a) => `Roda${axisWord(a, true)}`,
  },
  { pattern: /\b(maleter|porto|portaequipatges|trunk|boot|tailgate|maletero)\b/, zone: () => 'trunk', name: () => 'Maleter' },
  { pattern: /\b(para ?xocs|paraxocs|parachoques|bumper\w*)\b/, zone: (_s, a) => (a ? `${a}_bumper` : null), name: () => 'Para-xocs' },
  { pattern: /\b(parabris\w*|windshield|windscreen)\b/, zone: () => 'windshield', name: () => 'Parabrisa' },
  { pattern: /\b(lluna|luneta|rear window)\b/, zone: (_s, a) => (a === 'front' ? 'windshield' : 'rear_window'), name: () => 'Lluna posterior' },
  { pattern: /\b(far|fars|headlight\w*|faro\w*|optica)\b/, zone: (s) => (s ? `front_${s}_light` : 'front_bumper'), name: () => 'Far' },
  { pattern: /\b(pilot\w*|taillight\w*|calavera\w*)\b/, zone: (s) => (s ? `rear_${s}_light` : 'rear_bumper'), name: () => 'Pilot posterior' },
  { pattern: /\b(capo|capot|hood|bonnet)\b/, zone: () => 'hood', name: () => 'Capó' },
  { pattern: /\b(sostre|teulada|roof|techo)\b/, zone: () => 'roof', name: () => 'Sostre' },
  {
    pattern: /\b(porta|portes|door\w*|puerta\w*)\b/,
    zone: (s, a) => (s ? (a ? `${a}_${s}_door` : `${s}_side`) : null),
    name: (a) => `Porta${axisWord(a, true)}`,
  },
  {
    pattern: /\b(aleta|aletes|guardafang\w*|guardabarro\w*|fender\w*|wing|quarter)\b/,
    zone: (s, a) => (s ? (a ? `${a}_${s}_fender` : `${s}_side`) : null),
    name: (a) => `Aleta${axisWord(a, true)}`,
  },
  {
    pattern: /\b(lateral\w*|costat|side|panel\w*|rocker|sill\w*|estrep|faldo\w*|bajos)\b/,
    zone: (s) => (s ? `${s}_side` : null),
    name: (a) => `Lateral${axisWord(a, false)}`,
  },
]

interface LocationReading {
  zone: DamageZone | null
  /** Nom en català de la primera peça reconeguda, encara que no es pugui situar (falta el costat). */
  partName: string | null
}

function readLocation(location: string): LocationReading {
  const exact = ZONES[location]
  if (exact) return { zone: { key: location, ...exact }, partName: exact.label }

  const text = normalize(location)
  if (!text) return { zone: null, partName: null }
  const s = side(text)
  const a = axis(text)
  let partName: string | null = null
  for (const part of PARTS) {
    if (!has(text, part.pattern)) continue
    partName ??= part.name(a)
    const key = part.zone(s, a)
    if (key && ZONES[key]) return { zone: { key, ...ZONES[key] }, partName }
  }
  // Sense peça reconeguda, però amb el costat: es marca al lateral.
  if (s) return { zone: { key: `${s}_side`, ...ZONES[`${s}_side`] }, partName }
  return { zone: null, partName }
}

/** Zona del vehicle per al marcador, o null si el text no permet situar el dany. */
export function resolveDamageZone(location: string): DamageZone | null {
  return readLocation(location).zone
}

/** Text en anglès (Gemini de vegades no respon en català): es tradueix al nom del catàleg. */
const ENGLISH = /\b(front|rear|back|left|right|bumper|wheel|rim|tyre|tire|door|panel|hood|bonnet|trunk|boot|tailgate|fender|quarter|mirror|roof|windshield|windscreen|headlight|taillight|side|rocker|sill)\b/

/**
 * Etiqueta de zona en català:
 * - claus (`front_bumper`) i text en anglès («Rear bumper»): el nom del catàleg, o el de la peça si
 *   falta el costat («Front wheel» → «Roda davantera»);
 * - frases en català: es conserven, perquè poden dur detall («porta davantera esquerra, a prop de la maneta»).
 */
export function damageZoneLabel(location: string): string {
  const { zone, partName } = readLocation(location)
  const isKey = /^[a-z]+(_[a-z]+)*$/.test(location)
  if (zone && (isKey || ZONES[location])) return zone.label
  if (ENGLISH.test(normalize(location))) return zone?.label ?? partName ?? humanize(location)
  return humanize(location)
}

/** Zones del vehicle per a «Sense danys detectats a: …», en l'ordre de la volta. */
export const VEHICLE_AREAS = ['frontal', 'capó', 'lateral esquerre', 'lateral dret', 'sostre', 'llunes', 'part posterior'] as const
export type VehicleArea = (typeof VEHICLE_AREAS)[number]

function areaOfZone(key: string): VehicleArea {
  if (key === 'hood') return 'capó'
  if (key === 'roof') return 'sostre'
  if (key === 'windshield' || key === 'rear_window') return 'llunes'
  if (key.includes('left')) return 'lateral esquerre'
  if (key.includes('right')) return 'lateral dret'
  if (key.startsWith('front')) return 'frontal'
  return 'part posterior' // rear_bumper, trunk
}

/**
 * Zones on no s'ha detectat cap dany. És prudent: un dany sense costat indicat compta per als dos
 * laterals, un para-xocs sense eix per a davant i darrere, i si algun dany no es reconeix gens,
 * no s'afirma res (null).
 */
export function undamagedAreas(locations: readonly string[]): VehicleArea[] | null {
  const hit = new Set<VehicleArea>()
  for (const location of locations) {
    const { zone, partName } = readLocation(location)
    if (zone) {
      hit.add(areaOfZone(zone.key))
    } else if (partName?.startsWith('Para-xocs')) {
      hit.add('frontal').add('part posterior')
    } else if (partName) {
      hit.add('lateral esquerre').add('lateral dret')
    } else {
      return null
    }
  }
  return VEHICLE_AREAS.filter((area) => !hit.has(area))
}

/** «frontal, capó i sostre». */
export function joinCatalan(items: readonly string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} i ${items[items.length - 1]}`
}

const TYPES: { pattern: RegExp; label: string }[] = [
  { pattern: /\b(rascad\w*|scuff\w*|rozad\w*|fregad\w*|curb\w*|kerb\w*)\b|\brim damage\b/, label: 'Rascada' },
  { pattern: /\b(ratll\w*|scratch\w*|rayad\w*|rallad\w*)\b/, label: 'Ratllada' },
  { pattern: /\b(cop|cops|bony\w*|abony\w*|dent\w*|abollad\w*|bollo\w*)\b/, label: 'Cop' },
  { pattern: /\b(esquerd\w*|crack\w*|fissur\w*|griet\w*|estell\w*)\b/, label: 'Esquerda' },
  { pattern: /\b(trenca\w*|trencat\w*|broken|rot[ao]s?|rotura)\b/, label: 'Trencat' },
  // Genèric («damage», «dany»): com a mínim, en català.
  { pattern: /\b(damage\w*|dany|danys|daño\w*)\b/, label: 'Dany' },
]

/** Etiqueta curta del tipus de dany; si no se'n reconeix cap, el text de l'API. */
export function damageTypeLabel(type: string): string {
  const text = normalize(type)
  return TYPES.find((entry) => entry.pattern.test(text))?.label ?? humanize(type)
}

function humanize(text: string): string {
  return text.replace(/_/g, ' ').trim().replace(/^./, (first) => first.toUpperCase())
}
