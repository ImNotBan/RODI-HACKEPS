import { describe, expect, it } from 'vitest'
import { filterPlateInput, formatPlate, isValidPlate, normalizePlate, plateInputMode } from './plate'

describe('matrícula amb format estricte (FR-09)', () => {
  it('accepta entrades vàlides', () => {
    for (const plate of ['1234BCD', '0000BBB', '9876XYZ', '1234 BCD']) expect(isValidPlate(plate)).toBe(true)
    expect(filterPlateInput('1234BCD')).toEqual({ value: '1234BCD', rejected: false })
  })

  it('no afegeix lletres abans de les 4 xifres', () => {
    expect(filterPlateInput('12B', 'spanish', 'skip')).toEqual({ value: '12', rejected: true })
    expect(filterPlateInput('B1234', 'spanish', 'skip').value).toBe('1234')
  })

  it('no afegeix xifres després de les xifres', () => {
    expect(filterPlateInput('12345', 'spanish', 'skip')).toEqual({ value: '1234', rejected: true })
    expect(filterPlateInput('1234B5', 'spanish', 'skip').value).toBe('1234B')
  })

  it('rebutja vocals, Q i Ñ', () => {
    for (const bad of ['A', 'E', 'I', 'O', 'U', 'Q', 'Ñ']) {
      expect(filterPlateInput(`1234${bad}`, 'spanish', 'skip')).toEqual({ value: '1234', rejected: true })
      expect(isValidPlate(`1234${bad}BC`)).toBe(false)
    }
  })

  it('converteix minúscules a majúscules', () => {
    expect(filterPlateInput('1234bcd').value).toBe('1234BCD')
    expect(normalizePlate('1234 b.c-d')).toBe('1234BCD')
  })

  it('normalitza el text enganxat amb guions i talla a la part vàlida', () => {
    expect(filterPlateInput('1234-bcd')).toEqual({ value: '1234BCD', rejected: false })
    expect(filterPlateInput('1234 b.c-d')).toEqual({ value: '1234BCD', rejected: false })
    expect(filterPlateInput('12a34bcd').value).toBe('12')
    expect(filterPlateInput('1234 BAD').value).toBe('1234B')
  })

  it('no passa de 7 caràcters', () => {
    expect(filterPlateInput('1234BCDF')).toEqual({ value: '1234BCD', rejected: true })
    expect(filterPlateInput('1234BCDF', 'spanish', 'skip').value).toBe('1234BCD')
    expect(isValidPlate('1234BCDF')).toBe(false)
    expect(isValidPlate('123BCD')).toBe(false)
  })

  it('mostra la placa amb espai i tria el teclat', () => {
    expect(formatPlate('1234BCD')).toBe('1234 BCD')
    expect(formatPlate('12')).toBe('12')
    expect(formatPlate('0000-xxx')).toBe('0000 XXX')
    expect(plateInputMode('123')).toBe('numeric')
    expect(plateInputMode('1234')).toBe('text')
    expect(plateInputMode('1', 'manual')).toBe('text')
  })

  it('mode antic/estranger: lletres i xifres, màxim 10, sense símbols', () => {
    expect(filterPlateInput('l-1234-ab', 'manual')).toEqual({ value: 'L1234AB', rejected: false })
    expect(filterPlateInput('AB12CD34EF56', 'manual')).toEqual({ value: 'AB12CD34EF', rejected: true })
    expect(filterPlateInput('AB#12', 'manual', 'skip')).toEqual({ value: 'AB12', rejected: true })
    expect(isValidPlate('M1234AB', 'manual')).toBe(true)
    expect(isValidPlate('M1234AB', 'spanish')).toBe(false)
    expect(isValidPlate('', 'manual')).toBe(false)
    expect(formatPlate('M1234AB', 'manual')).toBe('M1234AB')
  })
})
