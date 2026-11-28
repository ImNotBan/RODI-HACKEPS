// Edmon: número d'informe RV-AAAAMMDD-HHMM a partir de l'hora d'inici (hora local).
import { describe, expect, it } from 'vitest'
import { reportNumber } from './CustomerReport'

describe('reportNumber', () => {
  it('fa servir la data i hora locals d\'inici', () => {
    const d = new Date(2026, 10, 28, 9, 5)
    expect(reportNumber({ created_at: d.toISOString() })).toBe('RV-20261128-0905')
  })
  it('sense data, «—»', () => {
    expect(reportNumber({})).toBe('—')
    expect(reportNumber({ created_at: 'no-és-data' })).toBe('—')
  })
})
