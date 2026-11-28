/**
 * Validació pura dels formularis (sense React), per poder-la provar i reutilitzar.
 *
 * Els rangs numèrics són comprovacions de seguretat PROVISIONALS de l'equip, no regles del repte.
 * Els camps obligatoris del flanc estan pendents de confirmació (Q-07).
 */

import type { SidewallCorrection, TreadCorrection, VehicleDraft } from '../../store/inspection.store'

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
export type VehicleFormValues = Record<VehicleField, string>

/** Majúscules i espais simples. No s'imposa el format espanyol: hi pot haver matrícules estrangeres. */
export function normalizePlate(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, ' ')
}

const PLATE_PATTERN = /^[A-Z0-9][A-Z0-9 -]{2,10}[A-Z0-9]$/
const TEXT_MAX = 40

export function validateVehicle(values: VehicleFormValues): ValidationResult<VehicleDraft, VehicleField> {
  const errors: FieldErrors<VehicleField> = {}
  const plate = normalizePlate(values.plate)
  const make = values.make.trim()
  const model = values.model.trim()

  if (!plate) errors.plate = 'La matrícula és obligatòria.'
  else if (!PLATE_PATTERN.test(plate)) {
    errors.plate = 'Matrícula no vàlida: de 4 a 12 lletres o xifres (es permeten espais i guions).'
  }
  if (make.length > TEXT_MAX) errors.make = `Màxim ${TEXT_MAX} caràcters.`
  if (model.length > TEXT_MAX) errors.model = `Màxim ${TEXT_MAX} caràcters.`

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, value: { plate, make, model } }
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
