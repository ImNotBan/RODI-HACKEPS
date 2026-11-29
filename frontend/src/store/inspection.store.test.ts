import { describe, expect, it } from 'vitest'
import type { InspectionData, WheelState } from './inspection.store'
import { getWheelProgress, toPersistedInspectionData } from './inspection.store'

const emptyWheel = () => ({
  sidewall: null,
  tread: null,
  sidewallCorrection: null,
  treadCorrection: null,
})

describe('persistència privada de la inspecció', () => {
  it('no desa el JPEG base64 retornat pel backend a sessionStorage', () => {
    const data: InspectionData = {
      startedAt: '2026-11-28T12:30:00+01:00',
      vehicle: null,
      wheels: { DE: emptyWheel(), DD: emptyWheel(), PE: emptyWheel(), PD: emptyWheel() },
      damages: {
        mock: false,
        result: [
          {
            id: 'damage-001',
            damage_type: 'scratch',
            location: 'front_bumper',
            severity: 'low',
            description: 'Ratllada visible.',
            evidence_available: true,
            evidence: { timestamp_seconds: 1.25, mime_type: 'image/jpeg', image_base64: '/9j/private' },
            confidence: 0,
          },
        ],
      },
      damageReview: {},
    }

    const persisted = toPersistedInspectionData(data)

    expect(persisted.damages?.result[0]).toMatchObject({
      evidence_available: false,
      evidence: null,
    })
    expect(JSON.stringify(persisted)).not.toContain('/9j/private')
  })
})

describe('progrés de roda', () => {
  it('no considera complet un resultat parcial del dibuix', () => {
    const wheel: WheelState = {
      ...emptyWheel(),
      sidewall: {
        mock: false,
        result: {
          width_mm: 205,
          aspect_ratio: 55,
          construction: 'R',
          rim_inches: 16,
          load_index: 91,
          load_kg: 615,
          speed_index: 'V',
          speed_kmh: 240,
          dot_week: 34,
          dot_year: 2023,
          confidence: 0.9,
        },
      },
      tread: {
        mock: false,
        result: {
          inner_mm: 4.8,
          center_mm: null,
          outer_mm: 4.6,
          minimum_mm: 4.6,
          status: 'ok',
          confidence: 0.7,
          failed_zones: { center: 'Unreadable.' },
        },
      },
    }

    expect(getWheelProgress(wheel)).toEqual({ sidewall: 'analyzed', tread: 'missing', complete: false })
  })
})
