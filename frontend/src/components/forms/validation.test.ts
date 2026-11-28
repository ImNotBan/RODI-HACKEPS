import { describe, expect, it } from 'vitest'
import type { SidewallCorrection } from '../../store/inspection.store'
import { correctionFromResult, fromReadableValues, serverFieldErrors, toManualValues } from './validation'

const CORRECTION: SidewallCorrection = {
  width_mm: 205,
  aspect_ratio: 55,
  construction: 'R',
  rim_inches: 16,
  load_index: 91,
  load_kg: 615,
  speed_index: 'V',
  speed_kmh: 240,
  dot_week: 7,
  dot_year: 2023,
}

describe('flanc manual ↔ servidor', () => {
  it('envia els camps com a text i el DOT com a SSAA, sense load_kg ni speed_kmh', () => {
    expect(toManualValues(CORRECTION)).toEqual({
      width_mm: '205',
      aspect_ratio: '55',
      construction: 'R',
      rim_inches: '16',
      load_index: '91',
      speed_index: 'V',
      dot_date: '0723',
    })
  })

  it('no envia dot_date si falta la setmana o l\'any, o si l\'any és anterior al 2000', () => {
    expect(toManualValues({ ...CORRECTION, dot_week: null })).not.toHaveProperty('dot_date')
    expect(toManualValues({ ...CORRECTION, dot_year: 1998 })).not.toHaveProperty('dot_date')
    expect(toManualValues({ ...CORRECTION, width_mm: null })).not.toHaveProperty('width_mm')
  })

  it('omple el formulari amb el que ha llegit el servidor i separa el DOT', () => {
    expect(fromReadableValues({ width_mm: '205', speed_index: 'V', dot_date: '2423' })).toEqual({
      width_mm: '205',
      speed_index: 'V',
      dot_week: '24',
      dot_year: '2023',
    })
    expect(fromReadableValues({ dot_date: 'ABCD' })).toEqual({})
  })

  it('marca els camps que demana el servidor, amb el DOT a setmana i any', () => {
    const errors = serverFieldErrors([
      { field: 'load_index', message: 'Enter the number after the tire size.' },
      { field: 'dot_date', message: 'Enter the final four digits of the DOT code.' },
    ])
    expect(Object.keys(errors).sort()).toEqual(['dot_week', 'dot_year', 'load_index'])
    expect(errors.load_index).toMatch(/índex de càrrega/)
  })

  it('converteix el resultat del servidor en correcció sense confidence', () => {
    const correction = correctionFromResult({ ...CORRECTION, load_kg: 615, speed_kmh: 240, confidence: 0 } as never)
    expect(correction).toEqual(CORRECTION)
    expect(correction).not.toHaveProperty('confidence')
  })
})
