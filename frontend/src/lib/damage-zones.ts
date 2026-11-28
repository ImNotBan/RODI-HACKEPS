/**
 * Zona i tipus d'un dany a partir del que retorna l'API (DamageResult.location / damage_type).
 *
 * El contracte els defineix com a text lliure. El mock fa servir claus (`front_bumper`), però
 * l'anàlisi real amb Gemini retorna frases en català («Para-xocs davanter», «porta del darrere
 * dreta», «rascada de llanta»). Aquí es reconeixen totes dues formes per poder posar el marcador
 * al cotxe 2D/3D. Si el text no permet situar el dany, no hi ha marcador i es mostra a la llista.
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

/** Peces reconegudes, en ordre: les més específiques primer («porta del maleter» és maleter, no porta). */
const PARTS: { pattern: RegExp; zone: (s: Side | null, a: Axis | null) => string | null }[] = [
  { pattern: /\b(retrovisor\w*|mirall\w*|mirror\w*|espejo\w*)\b/, zone: (s) => (s ? `${s}_mirror` : null) },
  { pattern: /\b(llanta|llantes|roda|rodes|rim|rims|wheel\w*|pneumatic\w*|neumatic\w*|tapacub\w*)\b/, zone: (s, a) => (s ? `${a ?? 'front'}_${s}_wheel` : null) },
  { pattern: /\b(maleter|porto|portaequipatges|trunk|boot|tailgate|maletero)\b/, zone: () => 'trunk' },
  { pattern: /\b(para ?xocs|paraxocs|parachoques|bumper\w*)\b/, zone: (_s, a) => (a ? `${a}_bumper` : null) },
  { pattern: /\b(parabris\w*|windshield|windscreen)\b/, zone: () => 'windshield' },
  { pattern: /\b(lluna|luneta|rear window)\b/, zone: (_s, a) => (a === 'front' ? 'windshield' : 'rear_window') },
  { pattern: /\b(far|fars|headlight\w*|faro\w*|optica)\b/, zone: (s) => (s ? `front_${s}_light` : 'front_bumper') },
  { pattern: /\b(pilot\w*|taillight\w*|calavera\w*)\b/, zone: (s) => (s ? `rear_${s}_light` : 'rear_bumper') },
  { pattern: /\b(capo|capot|hood|bonnet)\b/, zone: () => 'hood' },
  { pattern: /\b(sostre|teulada|roof|techo)\b/, zone: () => 'roof' },
  { pattern: /\b(porta|portes|door\w*|puerta\w*)\b/, zone: (s, a) => (s ? (a ? `${a}_${s}_door` : `${s}_side`) : null) },
  { pattern: /\b(aleta|aletes|guardafang\w*|guardabarro\w*|fender\w*|wing|quarter)\b/, zone: (s, a) => (s ? (a ? `${a}_${s}_fender` : `${s}_side`) : null) },
  { pattern: /\b(lateral\w*|costat|side|estrep|faldo\w*|bajos)\b/, zone: (s) => (s ? `${s}_side` : null) },
]

/** Zona del vehicle per al marcador, o null si el text no permet situar el dany. */
export function resolveDamageZone(location: string): DamageZone | null {
  const exact = ZONES[location]
  if (exact) return { key: location, ...exact }

  const text = normalize(location)
  if (!text) return null
  const s = side(text)
  const a = axis(text)
  for (const part of PARTS) {
    if (!has(text, part.pattern)) continue
    const key = part.zone(s, a)
    if (key && ZONES[key]) return { key, ...ZONES[key] }
  }
  // Sense peça reconeguda, però amb el costat: es marca al lateral.
  if (s) return { key: `${s}_side`, ...ZONES[`${s}_side`] }
  return null
}

/** Etiqueta de zona: la del catàleg per a claus (`front_bumper`); el text de l'API si ja és una frase. */
export function damageZoneLabel(location: string): string {
  const zone = resolveDamageZone(location)
  const isKey = /^[a-z]+(_[a-z]+)*$/.test(location)
  if (zone && (isKey || ZONES[location])) return zone.label
  return humanize(location)
}

const TYPES: { pattern: RegExp; label: string }[] = [
  { pattern: /\b(rascad\w*|scuff\w*|rozad\w*|fregad\w*)\b/, label: 'Rascada' },
  { pattern: /\b(ratll\w*|scratch\w*|rayad\w*|rallad\w*)\b/, label: 'Ratllada' },
  { pattern: /\b(cop|cops|bony\w*|abony\w*|dent\w*|abollad\w*|bollo\w*)\b/, label: 'Cop' },
  { pattern: /\b(esquerd\w*|crack\w*|fissur\w*|griet\w*|estell\w*)\b/, label: 'Esquerda' },
  { pattern: /\b(trenca\w*|trencat\w*|broken|rot[ao]s?|rotura)\b/, label: 'Trencat' },
]

/** Etiqueta curta del tipus de dany; si no se'n reconeix cap, el text de l'API. */
export function damageTypeLabel(type: string): string {
  const text = normalize(type)
  return TYPES.find((entry) => entry.pattern.test(text))?.label ?? humanize(type)
}

function humanize(text: string): string {
  return text.replace(/_/g, ' ').trim().replace(/^./, (first) => first.toUpperCase())
}
