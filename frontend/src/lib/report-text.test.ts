import { describe, expect, it } from 'vitest'
import type { DamageResult, TreadResult } from '../services/api-types'
import type { WheelState } from '../store/inspection.store'
import { buildReportData, type ReportInput } from './report-data'
import { buildRecommendation, buildReportResult, buildShareText, formatReportDate, joinCa } from './report-text'

// Valors amb la forma del contracte; només per a la prova.
const tread = (minimum: number, status: TreadResult['status']): TreadResult => ({
  inner_mm: minimum, center_mm: minimum, outer_mm: minimum, minimum_mm: minimum, status, confidence: 0.9,
})
const wheel = (minimum: number | null, status: TreadResult['status'] = 'ok'): WheelState => ({
  sidewall: null,
  tread: minimum === null ? null : { result: tread(minimum, status), mock: true },
  sidewallCorrection: null,
  treadCorrection: null,
})
const DAMAGE: DamageResult = {
  id: 'd1', damage_type: 'scratch', location: 'front_bumper', severity: 'low',
  description: 'Ratllada', evidence_available: true, confidence: 0.8,
}
const data = (wheels: Partial<ReportInput['wheels']>, damages: DamageResult[] | null = []) =>
  buildReportData({
    startedAt: '2026-11-28T12:30:00+01:00',
    vehicle: { plate: '0000 XXX', make: '', model: '' },
    wheels: { DE: wheel(null), DD: wheel(null), PE: wheel(null), PD: wheel(null), ...wheels },
    damages: damages === null ? null : { result: damages, mock: true },
  })

describe('joinCa', () => {
  it('uneix amb comes i «i»', () => {
    expect(joinCa(['a'])).toBe('a')
    expect(joinCa(['a', 'b'])).toBe('a i b')
    expect(joinCa(['a', 'b', 'c'])).toBe('a, b i c')
  })
})

describe('buildRecommendation', () => {
  it('tot correcte i mesurat', () => {
    expect(buildRecommendation(data({ DE: wheel(6), DD: wheel(6), PE: wheel(6), PD: wheel(6) }))).toBe(
      "Els quatre pneumàtics estan en bon estat. No s'han detectat danys a la carrosseria.",
    )
  })

  it('prioritza el que és il·legal i agrupa per estat', () => {
    const text = buildRecommendation(
      data({ DE: wheel(1.2, 'illegal'), DD: wheel(6), PE: wheel(2.6, 'replace'), PD: wheel(2.7, 'replace') }, [DAMAGE]),
    )
    expect(text).toBe(
      "Cal substituir la roda davantera esquerra abans de circular: la profunditat és inferior al mínim legal d'1,6 mm. " +
        'Recomanem substituir les rodes posterior esquerra i posterior dreta. ' +
        "S'ha documentat 1 dany a la carrosseria.",
    )
  })

  it('no afirma «bon estat» de rodes no mesurades i diu què falta', () => {
    expect(buildRecommendation(data({ DE: wheel(6) }, null))).toBe(
      'Els pneumàtics mesurats estan en bon estat. ' +
        "No s'han pogut mesurar les rodes davantera dreta, posterior esquerra i posterior dreta. " +
        "No s'ha revisat la carrosseria.",
    )
  })
})

describe('formatReportDate i buildShareText', () => {
  it('data en català', () => {
    expect(formatReportDate('2026-11-28T12:30:00+01:00')).toMatch(/28\/11\/(20)?26/)
  })

  it('resum per compartir amb avisos', () => {
    const report = data({ DE: wheel(4.6) })
    const text = buildShareText(report, buildRecommendation(report), '28/11/2026')
    expect(text).toContain('Matrícula: 0000 XXX · Data: 28/11/2026')
    expect(text).toContain('- Davantera esquerra: Correcte (mínim 4,6 mm)')
    expect(text).toContain('- Davantera dreta: Sense mesura')
    expect(text).toContain('Informe incomplet. Inclou resultats simulats.')
  })
})

describe('buildReportResult (regla provisional, Q-08/Q-18)', () => {
  it('urgent si alguna roda és il·legal; resum = primera frase', () => {
    const report = buildReportResult(data({ DE: wheel(1.2, 'illegal'), DD: wheel(6), PE: wheel(6), PD: wheel(6) }, []))
    expect(report.overall_status).toBe('urgent')
    expect(report.summary).toMatch(/^Cal substituir la roda davantera esquerra/)
    expect(report.recommendations).toEqual(["No s'han detectat danys a la carrosseria."])
  })

  it('attention si cal canviar, planificar o falta mesurar alguna roda', () => {
    expect(buildReportResult(data({ DE: wheel(3.5, 'plan'), DD: wheel(6), PE: wheel(6), PD: wheel(6) })).overall_status).toBe('attention')
    expect(buildReportResult(data({ DE: wheel(6) })).overall_status).toBe('attention')
  })

  it('ok amb les quatre rodes correctes, encara que hi hagi danys', () => {
    expect(buildReportResult(data({ DE: wheel(6), DD: wheel(6), PE: wheel(6), PD: wheel(6) }, [DAMAGE])).overall_status).toBe('ok')
  })
})
