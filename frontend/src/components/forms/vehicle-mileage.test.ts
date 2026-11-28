// Edmon: quilòmetres del formulari del vehicle (camp opcional).
import { describe, expect, it } from 'vitest'
import { parseMileage, validateVehicle } from './validation'

describe('parseMileage', () => {
  it('accepta xifres amb punts o espais de milers', () => {
    expect(parseMileage('84500')).toBe(84500)
    expect(parseMileage('84.500')).toBe(84500)
    expect(parseMileage(' 84 500 ')).toBe(84500)
  })
  it('buit és «sense dada»', () => {
    expect(parseMileage('')).toBeUndefined()
    expect(parseMileage(undefined)).toBeUndefined()
  })
  it('rebutja text, decimals i valors fora de rang', () => {
    expect(parseMileage('84,5')).toBeNaN()
    expect(parseMileage('abc')).toBeNaN()
    expect(parseMileage('-3')).toBeNaN()
    expect(parseMileage('99999999')).toBeNaN()
  })
})

describe('validateVehicle amb quilòmetres', () => {
  it('desa els km només si n\'hi ha', () => {
    expect(validateVehicle({ plate: '1234BCD', make: '', model: '' })).toEqual({
      ok: true,
      value: { plate: '1234BCD', make: '', model: '' },
    })
    expect(validateVehicle({ plate: '1234BCD', make: '', model: '', mileage_km: '84.500' })).toEqual({
      ok: true,
      value: { plate: '1234BCD', make: '', model: '', mileage_km: 84500 },
    })
  })
  it('marca error si els km no són vàlids', () => {
    const result = validateVehicle({ plate: '1234BCD', make: '', model: '', mileage_km: 'molts' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.mileage_km).toBeTruthy()
  })
})
