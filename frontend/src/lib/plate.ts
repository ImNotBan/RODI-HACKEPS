/**
 * Matrícules: funcions pures per a la màscara del camp, la foto i la validació.
 *
 * - `spanish`: format espanyol actual, 4 xifres + 3 consonants (sense vocals, Ñ ni Q). Ex.: 1234BCD.
 * - `manual`: matrícula antiga o estrangera, lletres i xifres, màxim 10, sense símbols.
 * Internament es desa sense espais («1234BCD»); `formatPlate` la mostra com a placa («1234 BCD»).
 */

export type PlateMode = 'spanish' | 'manual'

export const PLATE_LETTERS = 'BCDFGHJKLMNPRSTVWXYZ'
export const SPANISH_PLATE_LENGTH = 7
export const MANUAL_PLATE_MAX = 10
/**
 * Lectura de la matrícula per foto. Desactivada mentre /api/analyze/plate sigui simulat
 * (backend/app/vision/plate.py): ara el botó sempre acabaria demanant escriure-la a mà.
 * Quan hi hagi OCR real (mock: false), només cal posar-ho a true.
 */
export const PLATE_PHOTO_ENABLED = false

export const PLATE_FORMAT_HINT = 'Format: 4 xifres i 3 lletres (sense vocals)'

const SEPARATORS = /[\s.\-–—]+/g

/** Majúscules i sense espais, guions ni punts. No descarta cap altre caràcter. */
export function normalizePlate(raw: string): string {
  return raw.toUpperCase().replace(SEPARATORS, '')
}

/** El caràcter `char` pot anar a la posició `index` (0-based) del mode? */
export function isAllowedAt(char: string, index: number, mode: PlateMode): boolean {
  if (mode === 'manual') return index < MANUAL_PLATE_MAX && /^[A-Z0-9]$/.test(char)
  if (index < 4) return /^\d$/.test(char)
  if (index < SPANISH_PLATE_LENGTH) return PLATE_LETTERS.includes(char) && char.length === 1
  return false
}

export interface PlateFilterResult {
  /** Valor intern, sense espais. */
  value: string
  /** S'ha descartat algun caràcter (per al feedback de tremolor). */
  rejected: boolean
}

/**
 * Màscara del camp.
 * - `skip` (en escriure): els caràcters que no encaixen a la seva posició no s'afegeixen.
 * - `prefix` (en enganxar o llegir de la foto): es queda només amb la part vàlida des del principi.
 */
export function filterPlateInput(
  raw: string,
  mode: PlateMode = 'spanish',
  strategy: 'skip' | 'prefix' = 'prefix',
): PlateFilterResult {
  const chars = [...normalizePlate(raw)]
  let value = ''
  let rejected = false
  for (const char of chars) {
    if (isAllowedAt(char, value.length, mode)) {
      value += char
    } else {
      rejected = true
      if (strategy === 'prefix') break
    }
  }
  return { value, rejected }
}

export function isValidPlate(raw: string, mode: PlateMode = 'spanish'): boolean {
  const plate = normalizePlate(raw)
  if (mode === 'manual') return new RegExp(`^[A-Z0-9]{1,${MANUAL_PLATE_MAX}}$`).test(plate)
  return new RegExp(`^\\d{4}[${PLATE_LETTERS}]{3}$`).test(plate)
}

/** «1234BCD» → «1234 BCD». Les manuals i les incompletes de menys de 5 caràcters no canvien. */
export function formatPlate(plate: string, mode: PlateMode = 'spanish'): string {
  const clean = normalizePlate(plate)
  if (mode === 'manual' || clean.length <= 4) return clean
  return `${clean.slice(0, 4)} ${clean.slice(4)}`
}

/** El teclat que toca: numèric mentre falten xifres, text quan toquen lletres. */
export function plateInputMode(plate: string, mode: PlateMode = 'spanish'): 'numeric' | 'text' {
  return mode === 'spanish' && plate.length < 4 ? 'numeric' : 'text'
}
