/**
 * Validació pura dels formularis (sense React), per poder-la provar i reutilitzar.
 *
 * Els rangs numèrics són comprovacions de seguretat PROVISIONALS de l'equip, no regles del repte.
 * Els camps obligatoris del flanc estan pendents de confirmació (Q-07).
 */

import type {
  SidewallCorrectionRequiredDetail,
  SidewallManualField,
  SidewallResult,
} from '../../services/api-types'
import type { SidewallCorrection, TreadCorrection, VehicleDraft } from '../../store/inspection.store'
import { isValidPlate, normalizePlate, PLATE_FORMAT_HINT, type PlateMode } from '../../lib/plate'

export type FieldErrors<K extends string> = Partial<Record<K, string>>

export type ValidationResult<T, K extends string> =
  | { ok: true; value: T }
  | { ok: false; errors: FieldErrors<K> }

/** Accepta coma decimal («4,6»). Retorna null si està buit i NaN si no és un número. */
export function parseNumber(raw: string): number | null {
  const text = raw.trim().replace(',', '.')
  if (text === '') return null
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : Number.NaN
}

// --- Vehicle ----------------------------------------------------------------

export type VehicleField = keyof VehicleDraft
// Edmon: els km són opcionals al formulari (els tests i altres usos poden no passar-los).
export type VehicleFormValues = Record<Exclude<VehicleField, 'mileage_km'>, string> & { mileage_km?: string }

/** Límit de seguretat provisional (equip), no una regla del repte. */
const MILEAGE_MAX = 2_000_000

/**
 * Edmon: quilòmetres escrits al mòbil («123.456», «123 456» o «123456») → enter; buit → undefined.
 * Retorna NaN si no és un enter dins de rang.
 */
export function parseMileage(raw: string | undefined): number | undefined {
  const text = (raw ?? '').replace(/[\s.]/g, '')
  if (text === '') return undefined
  if (!/^\d+$/.test(text)) return Number.NaN
  const km = Number(text)
  return km <= MILEAGE_MAX ? km : Number.NaN
}

// Edmon: la matrícula fa servir les funcions pures de lib/plate (format estricte i mode manual).
export { normalizePlate } from '../../lib/plate'

export function isSpanishPlate(raw: string): boolean {
  return isValidPlate(raw, 'spanish')
}

const TEXT_MAX = 40

// Edmon: plateMode «spanish» (per defecte) exigeix 4 xifres + 3 consonants; «manual» és l'antiga/estrangera.
export function validateVehicle(
  values: VehicleFormValues,
  plateMode: PlateMode = 'spanish',
): ValidationResult<VehicleDraft, VehicleField> {
  const errors: FieldErrors<VehicleField> = {}
  const plate = normalizePlate(values.plate)
  const make = values.make.trim()
  const model = values.model.trim()

  if (!plate) errors.plate = 'La matrícula és obligatòria.'
  else if (!isValidPlate(plate, plateMode)) {
    errors.plate = plateMode === 'spanish' ? PLATE_FORMAT_HINT : 'Només lletres i xifres, màxim 10.'
  }
  if (make.length > TEXT_MAX) errors.make = `Màxim ${TEXT_MAX} caràcters.`
  if (model.length > TEXT_MAX) errors.model = `Màxim ${TEXT_MAX} caràcters.`
  const mileage = parseMileage(values.mileage_km)
  if (Number.isNaN(mileage)) errors.mileage_km = 'Escriu només xifres, p. ex. 84500.'

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, value: mileage === undefined ? { plate, make, model } : { plate, make, model, mileage_km: mileage } }
}

// --- Correcció del flanc ------------------------------------------------------

export type SidewallField = keyof SidewallCorrection
export type SidewallFormValues = Record<SidewallField, string>

interface IntegerRule {
  min: number
  max: number
  required: boolean
}

/** Rangs provisionals. required = provisional fins a resoldre Q-07. */
const SIDEWALL_INTEGER_RULES: Record<Exclude<SidewallField, 'construction' | 'speed_index'>, IntegerRule> = {
  width_mm: { min: 100, max: 400, required: true },
  aspect_ratio: { min: 20, max: 100, required: true },
  rim_inches: { min: 10, max: 26, required: true },
  load_index: { min: 50, max: 150, required: true },
  load_kg: { min: 100, max: 5000, required: false },
  speed_kmh: { min: 50, max: 420, required: false },
  dot_week: { min: 1, max: 53, required: false },
  dot_year: { min: 1990, max: new Date().getFullYear(), required: false },
}

export const SIDEWALL_REQUIRED_FIELDS: readonly SidewallField[] = [
  'width_mm',
  'aspect_ratio',
  'construction',
  'rim_inches',
  'load_index',
  'speed_index',
]

export function validateSidewall(
  values: SidewallFormValues,
): ValidationResult<SidewallCorrection, SidewallField> {
  const errors: FieldErrors<SidewallField> = {}
  const numbers: Partial<Record<SidewallField, number | null>> = {}

  for (const [field, rule] of Object.entries(SIDEWALL_INTEGER_RULES) as [
    keyof typeof SIDEWALL_INTEGER_RULES,
    IntegerRule,
  ][]) {
    const parsed = parseNumber(values[field])
    if (parsed === null) {
      if (rule.required) errors[field] = 'Camp obligatori.'
      numbers[field] = null
    } else if (!Number.isInteger(parsed)) {
      errors[field] = 'Ha de ser un número enter.'
    } else if (parsed < rule.min || parsed > rule.max) {
      errors[field] = `Ha d'estar entre ${rule.min} i ${rule.max}.`
    } else {
      numbers[field] = parsed
    }
  }

  const construction = values.construction.trim().toUpperCase()
  if (!construction) errors.construction = 'Camp obligatori.'
  else if (!/^[A-Z]{1,2}$/.test(construction)) errors.construction = 'Una o dues lletres (p. ex. R).'

  const speedIndex = values.speed_index.trim().toUpperCase()
  if (!speedIndex) errors.speed_index = 'Camp obligatori.'
  else if (!/^[A-Z]{1,2}$/.test(speedIndex)) errors.speed_index = 'Una o dues lletres (p. ex. V).'

  if (Object.keys(errors).length > 0) return { ok: false, errors }

  return {
    ok: true,
    value: {
      width_mm: numbers.width_mm ?? null,
      aspect_ratio: numbers.aspect_ratio ?? null,
      construction,
      rim_inches: numbers.rim_inches ?? null,
      load_index: numbers.load_index ?? null,
      load_kg: numbers.load_kg ?? null,
      speed_index: speedIndex,
      speed_kmh: numbers.speed_kmh ?? null,
      dot_week: numbers.dot_week ?? null,
      dot_year: numbers.dot_year ?? null,
    },
  }
}

// --- Flanc validat al servidor (POST /api/analyze/sidewall/manual) ----------------

/** Camps que el servidor rep tal qual (com a text). DOT va a part, com a dot_date. */
const MANUAL_DIRECT_FIELDS = [
  'width_mm',
  'aspect_ratio',
  'construction',
  'rim_inches',
  'load_index',
  'speed_index',
] as const satisfies readonly (SidewallField & SidewallManualField)[]

const pad2 = (value: number) => String(value).padStart(2, '0')

/**
 * Correcció del formulari → `values` del servidor. dot_date són 4 dígits SSAA (setmana i any),
 * així que només es pot enviar per a anys a partir del 2000. load_kg i speed_kmh no s'envien:
 * el servidor els calcula a partir dels índexs.
 */
export function toManualValues(correction: SidewallCorrection): Partial<Record<SidewallManualField, string>> {
  const values: Partial<Record<SidewallManualField, string>> = {}
  for (const field of MANUAL_DIRECT_FIELDS) {
    const value = correction[field]
    if (value !== null && value !== '') values[field] = String(value)
  }
  const { dot_week: week, dot_year: year } = correction
  if (week !== null && year !== null && year >= 2000 && year <= 2099) {
    values.dot_date = `${pad2(week)}${pad2(year % 100)}`
  }
  return values
}

/** Valors llegits pel servidor (readable_values) → text del formulari. */
export function fromReadableValues(
  readable: SidewallCorrectionRequiredDetail['readable_values'],
): Partial<SidewallFormValues> {
  const values: Partial<SidewallFormValues> = {}
  for (const field of MANUAL_DIRECT_FIELDS) {
    const value = readable[field]
    if (value) values[field] = value
  }
  const dot = readable.dot_date
  if (dot && /^\d{4}$/.test(dot)) {
    values.dot_week = String(Number(dot.slice(0, 2)))
    values.dot_year = String(2000 + Number(dot.slice(2)))
  }
  return values
}

/** Indicacions en català per als camps que el servidor marca (les seves són en anglès). */
const SERVER_FIELD_MESSAGES: Record<SidewallManualField, string> = {
  width_mm: 'Revisa l\'amplada: el número abans de la barra (p. ex. 205 a 205/55).',
  aspect_ratio: 'Revisa el perfil: el número després de la barra (p. ex. 55 a 205/55).',
  construction: 'Revisa la construcció: la lletra després del perfil (p. ex. R a R16).',
  rim_inches: 'Revisa la llanta: el número després de la construcció (p. ex. 16 a R16).',
  load_index: 'Revisa l\'índex de càrrega: el número després de la mida (p. ex. 91 a 91V).',
  speed_index: 'Revisa l\'índex de velocitat: la lletra després de la càrrega (p. ex. V a 91V).',
  dot_date: 'Revisa el DOT: els 4 últims dígits (setmana i any). Si no hi són, mira l\'altre costat.',
}

/** Camps marcats pel servidor → errors del formulari. dot_date es mostra a setmana i any. */
export function serverFieldErrors(fields: SidewallCorrectionRequiredDetail['fields']): FieldErrors<SidewallField> {
  const errors: FieldErrors<SidewallField> = {}
  for (const { field } of fields) {
    const message = SERVER_FIELD_MESSAGES[field]
    if (!message) continue
    if (field === 'dot_date') {
      errors.dot_week = message
      errors.dot_year = message
    } else {
      errors[field] = message
    }
  }
  return errors
}

/** Resultat validat pel servidor → correcció manual (sense confidence, que no aplica). */
export function correctionFromResult(result: SidewallResult): SidewallCorrection {
  const { confidence: _confidence, ...correction } = result
  return correction
}

// --- Correcció de la profunditat ------------------------------------------------

export type TreadField = keyof TreadCorrection
export type TreadFormValues = Record<TreadField, string>

export const TREAD_FIELDS: readonly TreadField[] = ['inner_mm', 'center_mm', 'outer_mm']

/** Rang provisional en mm; un pneumàtic nou de turisme sol tenir uns 8 mm. */
export const TREAD_MM_RANGE = { min: 0, max: 20 } as const

export function validateTread(values: TreadFormValues): ValidationResult<TreadCorrection, TreadField> {
  const errors: FieldErrors<TreadField> = {}
  const result: Partial<TreadCorrection> = {}

  for (const field of TREAD_FIELDS) {
    const parsed = parseNumber(values[field])
    if (parsed === null) errors[field] = 'Camp obligatori.'
    else if (Number.isNaN(parsed)) errors[field] = 'Introdueix un número (p. ex. 4,6).'
    else if (parsed < TREAD_MM_RANGE.min || parsed > TREAD_MM_RANGE.max) {
      errors[field] = `Ha d'estar entre ${TREAD_MM_RANGE.min} i ${TREAD_MM_RANGE.max} mm.`
    } else result[field] = parsed // sense arrodonir: un valor de la IA no editat ha de coincidir exactament
  }

  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, value: result as TreadCorrection }
}

/** Mínim de les tres zones. No classifica: la frontera de 4,0 mm està pendent (Q-06). */
export function treadMinimum(correction: TreadCorrection): number {
  return Math.min(correction.inner_mm, correction.center_mm, correction.outer_mm)
}
