import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { DamageResult } from '../../services/api-types'
import type { WheelId } from '../../lib/wheel-positions'
import { CustomerReport, type ReportDamage, type ReportTire } from './CustomerReport'

const tires: Record<WheelId, ReportTire> = {
  DE: { status: 'pendent' },
  DD: { status: 'pendent' },
  PE: { status: 'pendent' },
  PD: { status: 'pendent' },
}

describe('CustomerReport', () => {
  it('mostra el fotograma complet sense retallar-lo i n’indica el timestamp', () => {
    const damage: DamageResult = {
      id: 'damage-001',
      damage_type: 'scratch',
      location: 'front_bumper',
      severity: 'low',
      description: 'Ratllada visible.',
      evidence_available: true,
      evidence: { timestamp_seconds: 1.25, mime_type: 'image/jpeg', image_base64: '/9j/report' },
      confidence: 0,
    }
    const reportDamage: ReportDamage = {
      number: 1,
      damage,
      photoUrl: 'data:image/jpeg;base64,/9j/report',
      zoneLabel: 'Para-xocs davanter',
      typeLabel: 'Ratllada',
      source: 'auto',
    }

    const html = renderToStaticMarkup(<CustomerReport tires={tires} damages={[reportDamage]} />)

    expect(html).toContain('src="data:image/jpeg;base64,/9j/report"')
    expect(html).toContain('object-contain')
    expect(html).not.toContain('object-cover')
    expect(html).toContain('Fotograma del vídeo · 1,25 s')
  })
})
