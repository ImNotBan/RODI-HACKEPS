import { describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  const data = new Map<string, string>()
  Object.assign(globalThis, {
    sessionStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
      clear: () => data.clear(),
      key: (index: number) => [...data.keys()][index] ?? null,
      get length() {
        return data.size
      },
    },
  })
})

import type { InspectionResult } from '../services/api-types'
import type { InspectionData, WheelState } from './inspection.store'
import { countCompletedWheels, getWheelProgress, toPersistedInspectionData, useInspectionStore } from './inspection.store'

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

describe('demo guiada per roda', () => {
  it('carrega només la roda corresponent i conserva la marca mock', () => {
    const demo: InspectionResult = {
      mock: true,
      vehicle: { plate: '0000BBB', make: 'Demo', model: 'MVP', color: 'Blanc', mileage_km: 1 },
      inspection: { id: 'demo', created_at: '2026-11-29T10:00:00+01:00', status: 'completed' },
      tires: [{
        position: 'rear_left',
        sidewall: {
          width_mm: 205,
          aspect_ratio: 55,
          construction: 'R',
          rim_inches: 16,
          load_index: 91,
          load_kg: 615,
          speed_index: 'V',
          speed_kmh: 240,
          dot_week: 18,
          dot_year: 2021,
          confidence: 0.93,
        },
        tread: {
          inner_mm: 2.6,
          center_mm: 2.8,
          outer_mm: 2.7,
          minimum_mm: 2.6,
          status: 'replace',
          confidence: 0.9,
        },
        recommendation: 'Dada sintètica.',
      }],
      damages: [],
      report: { overall_status: 'attention', summary: 'Demo.', recommendations: [] },
    }

    const store = useInspectionStore.getState()
    store.startInspection()
    store.setSidewallCorrection('PE', demo.tires[0].sidewall)
    store.setTreadCorrection('PE', { inner_mm: 5, center_mm: 5, outer_mm: 5 })
    store.loadDemoWheel('PE', demo)

    const wheels = useInspectionStore.getState().wheels
    expect(wheels.PE.sidewall).toMatchObject({ mock: true, result: { width_mm: 205 } })
    expect(wheels.PE.tread).toMatchObject({ mock: true, result: { minimum_mm: 2.6 } })
    expect(wheels.PE.sidewallCorrection).toBeNull()
    expect(wheels.PE.treadCorrection).toBeNull()
    expect(wheels.DE).toEqual(emptyWheel())
    expect(countCompletedWheels(wheels)).toBe(1)

    store.startInspection()
    expect(() => store.loadDemoWheel('PE', { ...demo, mock: false })).toThrow('Expected synthetic demo data.')
    expect(useInspectionStore.getState().wheels.PE).toEqual(emptyWheel())
  })
})
