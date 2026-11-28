import { describe, expect, it } from 'vitest'
import type { DamageResult, SidewallResult, TreadResult } from '../services/api-types'
import type { WheelState } from '../store/inspection.store'
import { buildReportData, buildSidewallReport, buildTreadReport, toCustomerReport, type ReportInput } from './report-data'

// Valors amb la forma del contracte (backend/app/fixtures/inspection.json); només per a la prova.
const SIDEWALL: SidewallResult = {
  width_mm: 205, aspect_ratio: 55, construction: 'R', rim_inches: 16, load_index: 91, load_kg: 615,
  speed_index: 'V', speed_kmh: 240, dot_week: 34, dot_year: 2023, confidence: 0.96,
}
const TREAD: TreadResult = {
  inner_mm: 4.7, center_mm: 4.8, outer_mm: 4.6, minimum_mm: 4.6, status: 'ok', confidence: 0.91,
}
const DAMAGE: DamageResult = {
  id: 'damage-001', damage_type: 'scratch', location: 'front_bumper', severity: 'low',
  description: 'Ratllada superficial al para-xocs davanter.', evidence_available: true, confidence: 0.87,
}

const aiWheel = (mock = true): WheelState => ({
  sidewall: { result: SIDEWALL, mock },
  tread: { result: TREAD, mock },
  sidewallCorrection: null,
  treadCorrection: null,
})
const emptyWheel = (): WheelState => ({ sidewall: null, tread: null, sidewallCorrection: null, treadCorrection: null })

const input = (wheels: Partial<ReportInput['wheels']> = {}, extra: Partial<ReportInput> = {}): ReportInput => ({
  startedAt: '2026-11-28T12:30:00+01:00',
  vehicle: { plate: '0000 XXX', make: 'SEAT', model: 'León' },
  wheels: { DE: emptyWheel(), DD: emptyWheel(), PE: emptyWheel(), PD: emptyWheel(), ...wheels },
  damages: null,
  ...extra,
})

describe('origen dels valors', () => {
  it('sense correcció, tot ve de la IA i conserva la marca mock', () => {
    const report = buildSidewallReport({ result: SIDEWALL, mock: true }, null)
    expect(report.source).toBe('ai')
    expect(report.fields.width_mm).toEqual({ value: 205, source: 'ai' })
    expect(report.aiConfidence).toBe(0.96)
    expect(report.mock).toBe(true)
  })

  it('un valor confirmat sense canvis continua sent de la IA; un de modificat és manual', () => {
    const { confidence: _confidence, ...rest } = SIDEWALL
    void _confidence
    const report = buildSidewallReport({ result: SIDEWALL, mock: false }, { ...rest, dot_year: 2022 })
    expect(report.fields.width_mm.source).toBe('ai')
    expect(report.fields.dot_year).toEqual({ value: 2022, source: 'manual' })
    expect(report.source).toBe('mixed')
  })

  it('tot manual sense IA: sense confiança ni mock', () => {
    const report = buildTreadReport(null, { inner_mm: 2.9, center_mm: 3.1, outer_mm: 3.0 })
    expect(report.source).toBe('manual')
    expect(report.aiConfidence).toBeNull()
    expect(report.mock).toBe(false)
    expect(report.minimum_mm).toBe(2.9)
    expect(report.status).toBe('replace')
    expect(report.statusSource).toBe('computed')
  })

  it("si la profunditat és tota de la IA, es respecta l'estat de l'API", () => {
    const report = buildTreadReport({ result: TREAD, mock: true }, null)
    expect(report).toMatchObject({ minimum_mm: 4.6, status: 'ok', statusSource: 'ai' })
  })

  it('una zona corregida recalcula el mínim i l\'estat amb lib/tread-status', () => {
    const report = buildTreadReport({ result: TREAD, mock: true }, { inner_mm: 4.7, center_mm: 4.8, outer_mm: 1.5 })
    expect(report.zones.outer_mm).toEqual({ value: 1.5, source: 'manual' })
    expect(report).toMatchObject({ minimum_mm: 1.5, status: 'illegal', statusSource: 'computed', source: 'mixed' })
  })

  it('un camp buidat a la correcció queda com a desconegut', () => {
    const { confidence: _confidence, ...rest } = SIDEWALL
    void _confidence
    const report = buildSidewallReport({ result: SIDEWALL, mock: true }, { ...rest, load_kg: null })
    expect(report.fields.load_kg).toEqual({ value: null, source: 'missing' })
  })
})

describe('buildReportData', () => {
  it('inspecció buida: incompleta i sense estat global', () => {
    const data = buildReportData(input())
    expect(data.completeness).toMatchObject({ completeWheels: 0, totalWheels: 4, isComplete: false })
    expect(data.overallTreadStatus).toBeNull()
    expect(data.usesMockData).toBe(false)
  })

  it('inspecció completa: estat més greu, mock i dades manuals', () => {
    const data = buildReportData(
      input(
        {
          DE: aiWheel(),
          DD: aiWheel(),
          PE: { ...aiWheel(), treadCorrection: { inner_mm: 2.8, center_mm: 2.7, outer_mm: 2.6 } },
          PD: aiWheel(),
        },
        { damages: { result: [DAMAGE], mock: true } },
      ),
    )
    expect(data.completeness).toMatchObject({ completeWheels: 4, missingWheels: [], isComplete: true })
    expect(data.overallTreadStatus).toBe('replace')
    expect(data.usesMockData).toBe(true)
    expect(data.hasManualData).toBe(true)
    expect(data.tires.map((tire) => tire.position)).toEqual(['front_left', 'front_right', 'rear_left', 'rear_right'])
  })

  it('els danys descartats surten de l\'informe; els confirmats queden marcats', () => {
    const second: DamageResult = { ...DAMAGE, id: 'damage-002' }
    const data = buildReportData(
      input({}, { damages: { result: [DAMAGE, second], mock: true }, damageReview: { 'damage-001': 'discarded', 'damage-002': 'confirmed' } }),
    )
    expect(data.damages.items.map((damage) => damage.id)).toEqual(['damage-002'])
    expect(data.damages.confirmedIds).toEqual(['damage-002'])
    expect(data.damages.discardedCount).toBe(1)
  })

  it('sense vídeo de danys analitzat no és completa', () => {
    const data = buildReportData(input({ DE: aiWheel(), DD: aiWheel(), PE: aiWheel(), PD: aiWheel() }))
    expect(data.completeness).toMatchObject({ completeWheels: 4, damagesAnalyzed: false, isComplete: false })
  })
})

describe('toCustomerReport', () => {
  it('resumeix per roda amb la talla i treu els camps interns dels danys', () => {
    const customer = toCustomerReport(
      buildReportData(input({ DE: aiWheel() }, { damages: { result: [DAMAGE], mock: true } })),
    )
    expect(customer.tires[0]).toMatchObject({ wheel: 'DE', status: 'ok', minimum_mm: 4.6, size: '205/55 R16 91V', source: 'ai' })
    expect(customer.tires[1]).toMatchObject({ wheel: 'DD', status: null, size: null, source: 'missing' })
    expect(customer.damages[0]).not.toHaveProperty('confidence')
    expect(customer.usesMockData).toBe(true)
  })
})

describe('buildTreadReport with a partial analysis', () => {
  const PARTIAL: TreadResult = {
    inner_mm: null,
    center_mm: 3.01,
    outer_mm: 0.43,
    minimum_mm: 0.43,
    status: 'illegal',
    confidence: 0.38,
    failed_zones: { inner: 'Tread surface edge is not visible on both sides of the coin.' },
  }

  it('keeps the measured zones and says why the missing one failed', () => {
    const report = buildTreadReport({ result: PARTIAL, mock: false }, null)
    expect(report.zones.center_mm).toEqual({ value: 3.01, source: 'ai' })
    expect(report.zones.inner_mm.value).toBeNull()
    expect(report.failedZones).toEqual({ inner: PARTIAL.failed_zones?.inner })
    // Without the three zones there is no final status yet.
    expect(report.status).toBeNull()
  })

  it('drops the reason once the zone is entered by hand', () => {
    const report = buildTreadReport({ result: PARTIAL, mock: false }, { inner_mm: 4.4, center_mm: 3.01, outer_mm: 0.43 })
    expect(report.failedZones).toEqual({})
    expect(report.status).not.toBeNull()
  })
})
