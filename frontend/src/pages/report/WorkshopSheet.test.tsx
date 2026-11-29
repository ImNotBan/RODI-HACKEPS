import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { WorkshopSheetVisual } from '../../store/selectors'
import { WorkshopSheet } from './WorkshopSheet'

const baseData = (): WorkshopSheetVisual => ({
  plate: '0000 XXX',
  make: 'SEAT',
  model: 'León',
  missing: [],
  usesMockData: false,
  hasManualData: false,
  tires: [],
  damagesAnalyzed: true,
  damagesMock: false,
  discardedCount: 0,
  damages: [],
})

describe('WorkshopSheet', () => {
  it("mostra la captura i l'instant del vídeo per al dany documentat", () => {
    const data = baseData()
    data.damages = [
      {
        id: 'damage-001',
        number: 1,
        zone: 'Para-xocs davanter',
        type: 'Ratllada',
        severity: 'Lleu',
        description: 'Ratllada visible.',
        confidence: 'Sense calibrar',
        review: 'Confirmat',
        evidence: 'Sí · fotograma 1,25 s',
        photoUrl: 'data:image/jpeg;base64,/9j/report',
        evidenceTimestampSeconds: 1.25,
      },
    ]

    const html = renderToStaticMarkup(<WorkshopSheet data={data} date="28/11/2026" />)

    expect(html).toContain('src="data:image/jpeg;base64,/9j/report"')
    expect(html).toContain('alt="Captura del vídeo del dany 1: Para-xocs davanter"')
    expect(html).toContain('object-contain')
    expect(html).toContain('Fotograma del vídeo · 1,25 s')
  })

  it('manté el text de fallback quan no hi ha cap captura', () => {
    const data = baseData()
    data.damages = [
      {
        id: 'damage-001',
        number: 1,
        zone: 'Para-xocs davanter',
        type: 'Ratllada',
        severity: 'Lleu',
        description: 'Ratllada visible.',
        confidence: '—',
        review: 'Pendent de revisar',
        evidence: 'No',
      },
    ]

    const html = renderToStaticMarkup(<WorkshopSheet data={data} date="28/11/2026" />)

    expect(html).not.toContain('<img')
    expect(html).toContain('>No</td>')
  })
})
