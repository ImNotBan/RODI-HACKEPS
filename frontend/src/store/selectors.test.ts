import { describe, expect, it } from 'vitest'
import { buildSidewallReport, buildTreadReport } from '../lib/report-data'
import type { SidewallResult, TreadResult } from '../services/api-types'
import {
  formatMm,
  formatTireAge,
  nextUncapturedWheel,
  sidewallFieldsVisual,
  treadZonesVisual,
  type WheelView,
} from './selectors'
import type { WheelId } from '../lib/wheel-positions'

// Valors amb la forma del contracte (backend/app/fixtures/inspection.json); només per a la prova.
const SIDEWALL: SidewallResult = {
  width_mm: 205, aspect_ratio: 55, construction: 'R', rim_inches: 16, load_index: 91, load_kg: 615,
  speed_index: 'V', speed_kmh: 240, dot_week: 34, dot_year: 2023, confidence: 0.96,
}
const TREAD: TreadResult = {
  inner_mm: 4.7, center_mm: 3.5, outer_mm: 2.6, minimum_mm: 2.6, status: 'replace', confidence: 0.9,
}

describe('formats', () => {
  it('mm amb coma decimal', () => {
    expect(formatMm(4.6)).toBe('4,6')
    expect(formatMm(3)).toBe('3,0')
    expect(formatMm(null)).toBeUndefined()
  })

  it('antiguitat a partir del DOT', () => {
    const reference = new Date('2026-11-28T12:00:00Z')
    expect(formatTireAge(34, 2023, reference)).toBe('3 anys')
    expect(formatTireAge(10, 2026, reference)).toBe('< 1 any')
    expect(formatTireAge(null, 2023, reference)).toBeUndefined()
    expect(formatTireAge(10, 2030, reference)).toBeUndefined() // DOT futur: no es mostra
  })
})

describe('visuals de roda', () => {
  it('zones: cada zona amb el seu semàfor i valor', () => {
    const zones = treadZonesVisual(buildTreadReport({ result: TREAD, mock: true }, null), false)
    expect(zones).toEqual({
      interior: { status: 'correcte', value: '4,7' },
      centre: { status: 'planificar', value: '3,5' },
      exterior: { status: 'canviar', value: '2,6' },
    })
  })

  it("la zona mínima pren l'estat de l'API (Q-06: no contradiu la roda)", () => {
    const api: TreadResult = { inner_mm: 5, center_mm: 4, outer_mm: 4.5, minimum_mm: 4, status: 'plan', confidence: 0.9 }
    const zones = treadZonesVisual(buildTreadReport({ result: api, mock: false }, null), false)
    expect(zones.centre).toEqual({ status: 'planificar', value: '4,0' })
    expect(zones.interior.status).toBe('correcte')
  })

  it('un valor malformat de l\'API no fa caure la pantalla', () => {
    const bad: TreadResult = { ...TREAD, center_mm: -1, minimum_mm: -1 }
    expect(() => treadZonesVisual(buildTreadReport({ result: bad, mock: true }, { inner_mm: 4.7, center_mm: -1, outer_mm: 2.6 }), false)).not.toThrow()
  })

  it('zones sense dada: processant si hi ha anàlisi en curs', () => {
    const empty = buildTreadReport(null, null)
    expect(treadZonesVisual(empty, true).centre).toEqual({ status: 'processant' })
    expect(treadZonesVisual(empty, false).centre).toEqual({ status: 'pendent' })
  })

  it('flanc: etiquetes del wireframe, unitats i marca manual', () => {
    const { confidence: _c, ...correction } = SIDEWALL
    void _c
    const fields = sidewallFieldsVisual(
      buildSidewallReport({ result: SIDEWALL, mock: true }, { ...correction, speed_index: 'W' }),
      new Date('2026-11-28T12:00:00Z'),
    )
    expect(fields.map((f) => f.label)).toEqual([
      'Amplada', 'Perfil', 'Construcció', 'Llanta', 'Índex de càrrega', 'Índex de velocitat', 'DOT', 'Antiguitat',
    ])
    expect(fields[0]).toEqual({ label: 'Amplada', value: '205 mm', manual: false })
    expect(fields[4].value).toBe('91 · 615 kg')
    expect(fields[5]).toEqual({ label: 'Índex de velocitat', value: 'W · 240 km/h', manual: true })
    expect(fields[6].value).toBe('34/2023')
    expect(fields[7].value).toBe('3 anys')
  })
})

describe('nextUncapturedWheel', () => {
  const ORDER: WheelId[] = ['DE', 'PE', 'PD', 'DD']
  const views = (captured: WheelId[]) =>
    Object.fromEntries(ORDER.map((id) => [id, { captured: captured.includes(id) } as WheelView])) as Record<WheelId, WheelView>

  it("segueix l'ordre de captura i salta les ja capturades", () => {
    expect(nextUncapturedWheel(views([]), ORDER)).toBe('DE')
    expect(nextUncapturedWheel(views(['DE']), ORDER, 'DE')).toBe('PE')
    expect(nextUncapturedWheel(views(['DE', 'PE']), ORDER, 'PE')).toBe('PD')
  })

  it("torna al principi si en falta una d'abans", () => {
    expect(nextUncapturedWheel(views(['PE', 'PD', 'DD']), ORDER, 'DD')).toBe('DE')
  })

  it('null quan totes estan capturades', () => {
    expect(nextUncapturedWheel(views(ORDER), ORDER, 'DD')).toBeNull()
  })
})
