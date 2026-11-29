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
  undamagedAreas: null,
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
    // Sense regió: només la foto, sense cercle.
    expect(html).not.toContain('rounded-[50%]')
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

  it('com la fitxa de referència: dany encerclat, estats, zones sense danys i conformitat', () => {
    const data = baseData()
    data.damages = [
      {
        id: 'damage-001',
        number: 1,
        zone: 'Para-xocs posterior, cantonada dreta',
        type: 'Cop',
        severity: 'Moderat',
        description: 'Cop amb deformació.',
        confidence: 'Sense calibrar',
        review: 'Pendent de verificar',
        evidence: 'Sí · fotograma 21,5 s',
        photoUrl: 'data:image/jpeg;base64,/9j/x',
        photoRegion: { x: 0.4, y: 0.5, width: 0.2, height: 0.2 },
        evidenceTimestampSeconds: 21.5,
      },
    ]
    data.undamagedAreas = ['frontal', 'capó', 'sostre']

    const html = renderToStaticMarkup(<WorkshopSheet data={data} date="29/11/2026" />)

    expect(html).toContain('rounded-[50%]') // cercle al voltant del dany
    expect(html).toContain('Pendent de verificar')
    expect(html).toContain('Sense danys detectats a: frontal, capó i sostre.')
    expect(html).toContain('Color: per omplir')
    expect(html).toContain('Conformitat del client')
    expect(html).toContain('Recepció · Rodi Motor Services')
  })
})
