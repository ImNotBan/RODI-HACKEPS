import { describe, expect, it } from 'vitest'
import { OK_AT_4MM, classifyTread, formatTreadMm, worstTreadStatus } from './tread-status'

// FR-05 · casos de frontera de docs/requirements.md
describe('classifyTread', () => {
  it.each([
    [0, 'illegal'],
    [1.2, 'illegal'], // exemple del briefing
    [1.59, 'illegal'],
    [1.6, 'replace'],
    [2.2, 'replace'], // exemple del briefing
    [2.99, 'replace'],
    [3.0, 'plan'],
    [3.99, 'plan'],
    [3.999, 'plan'], // no s'arrodoneix
    [4.01, 'ok'],
    [8, 'ok'], // exemple del briefing: pneumàtic nou
  ] as const)('%s mm → %s', (depth, expected) => {
    expect(classifyTread(depth)).toBe(expected)
  })

  // Q-06: 4,00 mm no té expectativa definitiva. Es proven les dues lectures
  // i que el valor per defecte segueix la constant OK_AT_4MM.
  describe('4,00 mm (pendent de Q-06)', () => {
    it('segons la regla (OK_AT_4MM = true) és correcte', () => {
      expect(classifyTread(4.0, { okAt4mm: true })).toBe('ok')
    })
    it("segons l'exemple del briefing (OK_AT_4MM = false) és planificar", () => {
      expect(classifyTread(4.0, { okAt4mm: false })).toBe('plan')
    })
    it('per defecte segueix OK_AT_4MM', () => {
      expect(classifyTread(4.0)).toBe(OK_AT_4MM ? 'ok' : 'plan')
    })
  })

  it.each([-0.1, Number.NaN, Number.POSITIVE_INFINITY])('rebutja %s', (depth) => {
    expect(() => classifyTread(depth)).toThrow(RangeError)
  })
})

describe('worstTreadStatus', () => {
  it("retorna l'estat més greu", () => {
    expect(worstTreadStatus(['ok', 'replace', null, 'plan'])).toBe('replace')
    expect(worstTreadStatus(['ok', 'illegal'])).toBe('illegal')
  })
  it('retorna null si no hi ha cap estat', () => {
    expect(worstTreadStatus([null, undefined])).toBeNull()
  })
})

describe('formatTreadMm', () => {
  it('mostra un decimal com a mínim i dos com a màxim, amb coma', () => {
    expect(formatTreadMm(4.6)).toBe('4,6')
    expect(formatTreadMm(4)).toBe('4,0')
    expect(formatTreadMm(4.25)).toBe('4,25')
    expect(formatTreadMm(1.55)).toBe('1,55')
  })
})
