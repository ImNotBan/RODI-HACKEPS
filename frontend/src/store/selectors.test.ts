import { describe, expect, it } from 'vitest'
import { buildReportData, buildSidewallReport, buildTreadReport } from '../lib/report-data'
import type { SidewallResult, TreadResult } from '../services/api-types'
import { ApiError } from '../services/http/client'
import {
  calibratedConfidence,
  confidenceText,
  customerReportVisual,
  damageEvidenceUrl,
  errorMessage,
  formatMm,
  formatTireAge,
  nextUncapturedWheel,
  sidewallFieldsVisual,
  treadZonesVisual,
  workshopSheetVisual,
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

  it('construeix una URL local per al JPEG d\'evidència retornat pel backend', () => {
    expect(
      damageEvidenceUrl({
        id: 'd1',
        damage_type: 'scratch',
        location: 'front_bumper',
        severity: 'low',
        description: 'Ratllada',
        evidence_available: true,
        evidence: { timestamp_seconds: 1.25, mime_type: 'image/jpeg', image_base64: '/9j/' },
        confidence: 0,
      }),
    ).toBe('data:image/jpeg;base64,/9j/')
  })

  it('tradueix els errors actuals de profunditat i vídeo', () => {
    expect(errorMessage(new ApiError('TREAD_IMAGE_TOO_LARGE', 'too large', 413))).toContain('massa gran')
    expect(errorMessage(new ApiError('UNSUPPORTED_DAMAGE_VIDEO_TYPE', 'bad video', 415))).toContain('vídeo')
    expect(errorMessage(new ApiError('DAMAGE_ANALYSIS_UNAVAILABLE', 'offline', 503))).toContain('danys')
  })
})

describe('visuals de roda', () => {
  it('zones: cada zona amb el seu semàfor i valor', () => {
    const zones = treadZonesVisual(buildTreadReport({ result: TREAD, mock: true }, null), false)
    expect(zones).toEqual({
      interior: { status: 'correcte', mm: 4.7 },
      centre: { status: 'planificar', mm: 3.5 },
      exterior: { status: 'canviar', mm: 2.6 },
    })
  })

  it("la zona mínima pren l'estat de l'API (Q-06: no contradiu la roda)", () => {
    const api: TreadResult = { inner_mm: 5, center_mm: 4, outer_mm: 4.5, minimum_mm: 4, status: 'plan', confidence: 0.9 }
    const zones = treadZonesVisual(buildTreadReport({ result: api, mock: false }, null), false)
    expect(zones.centre).toEqual({ status: 'planificar', mm: 4 })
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

describe("visuals de l'informe", () => {
  const input = (damages: boolean) => ({
    startedAt: '2026-11-28T12:30:00+01:00',
    vehicle: { plate: '0000 XXX', make: 'SEAT', model: '' },
    wheels: {
      DE: { sidewall: { result: SIDEWALL, mock: true }, tread: { result: TREAD, mock: true }, sidewallCorrection: null, treadCorrection: null },
      DD: { sidewall: null, tread: null, sidewallCorrection: null, treadCorrection: { inner_mm: 5, center_mm: 5, outer_mm: 5 } },
      PE: { sidewall: null, tread: null, sidewallCorrection: null, treadCorrection: null },
      PD: { sidewall: null, tread: null, sidewallCorrection: null, treadCorrection: null },
    },
    damages: damages
      ? {
          result: [
            {
              id: 'd1',
              damage_type: 'dent',
              location: 'rear_right_door',
              severity: 'medium' as const,
              description: 'Cop',
              evidence_available: true,
              evidence: { timestamp_seconds: 1.25, mime_type: 'image/jpeg' as const, image_base64: '/9j/report' },
              confidence: 0.82,
            },
          ],
          mock: false,
        }
      : null,
  })

  it('informe del client: vehicle parcial, dades finals per roda, origen i danys (sense inventar res)', () => {
    const visual = customerReportVisual(buildReportData(input(true)))
    // Vehicle: només el que s'ha recollit; cap color ni quilòmetres inventats.
    expect(visual.vehicle).toEqual({ plate: '0000 XXX', make: 'SEAT', model: undefined })
    expect(visual.inspection).toEqual({ created_at: '2026-11-28T12:30:00+01:00' })
    expect(visual.reportMock).toBe(true)
    expect(visual.report.overall_status).toBe('attention')

    // DE: tot de la IA → origen «auto», confiança, estat per zona.
    expect(visual.tires.DE).toMatchObject({
      status: 'canviar',
      source: 'auto',
      mock: true,
      zoneStatus: { interior: 'correcte', centre: 'planificar', exterior: 'canviar' },
    })
    expect(visual.tires.DE.tire?.tread).toMatchObject({ inner_mm: 4.7, minimum_mm: 2.6, confidence: 0.9 })
    expect(visual.tires.DE.tire?.sidewall).toMatchObject({ width_mm: 205, speed_index: 'V' })

    // DD: només dibuix introduït a mà → origen «manual», sense confiança ni flanc.
    expect(visual.tires.DD).toMatchObject({ status: 'correcte', source: 'manual', mock: false })
    expect(visual.tires.DD.tire?.tread?.confidence).toBeUndefined()
    expect(visual.tires.DD.tire?.sidewall).toBeUndefined()

    // PE: sense dades.
    expect(visual.tires.PE).toMatchObject({ status: 'pendent', tire: undefined, source: undefined })

    expect(visual.damages).toEqual([
      expect.objectContaining({
        number: 1,
        photoUrl: 'data:image/jpeg;base64,/9j/report',
        zoneLabel: 'Porta posterior dreta',
        typeLabel: 'Cop',
        source: 'auto',
        mock: false,
      }),
    ])
  })

  it('fitxa del taller: origen de l\'estat, confiança, mancances i danys', () => {
    const sheet = workshopSheetVisual(buildReportData(input(true)), new Date('2026-11-28T12:00:00Z'))
    expect(sheet.tires[0]).toMatchObject({ wheel: 'DE', statusOrigin: 'IA', minimum: '2,6', aiConfidence: '90 %', mock: true })
    expect(sheet.tires[1]).toMatchObject({ wheel: 'DD', statusOrigin: 'Calculat (valors a mà)', minimum: '5,0', mock: false })
    expect(sheet.tires[1].zones[0]).toEqual({ label: 'Interior', value: '5,0', manual: true })
    expect(sheet.missing).toEqual(['Sense resultat complet: DD, PE, PD'])
    expect(sheet.make).toBe('SEAT')
    expect(sheet.model).toBeUndefined()
    expect(sheet.damages[0]).toMatchObject({
      photoUrl: 'data:image/jpeg;base64,/9j/report',
      evidenceTimestampSeconds: 1.25,
      evidence: 'Sí · fotograma 1,25 s',
    })
  })
})

describe('confiança sense calibrar', () => {
  it('amb un algoritme real, 0 vol dir «sense calibrar», no 0 %', () => {
    expect(calibratedConfidence(0, false)).toBeNull()
    expect(confidenceText(0, false)).toBe('Sense calibrar')
  })

  it('els valors calibrats i els simulats es mostren com a percentatge', () => {
    expect(calibratedConfidence(0.82, false)).toBe(0.82)
    expect(confidenceText(0.82, false)).toBe('82 %')
    expect(confidenceText(0, true)).toBe('0 %')
    expect(confidenceText(null, false)).toBeUndefined()
  })
})
