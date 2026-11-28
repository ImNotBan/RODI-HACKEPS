import { describe, expect, it } from 'vitest'
import type { InspectionData } from './inspection.store'
import { toPersistedInspectionData } from './inspection.store'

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
