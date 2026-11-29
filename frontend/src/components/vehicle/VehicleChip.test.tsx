import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DASH } from '../ui/format'
import { EuPlate } from './VehicleChip'

/** Només el text visible (les coordenades de l'SVG no compten). */
const plateText = (plate?: string | null) => renderToStaticMarkup(<EuPlate plate={plate} />).replace(/<[^>]*>/g, ' ')

describe('EuPlate — matrícula de la capçalera', () => {
  it('formata la matrícula desada sense espais com a placa («1234 BCD»)', () => {
    expect(plateText('1234BCD')).toContain('1234 BCD')
    expect(plateText('4827 KLM')).toContain('4827 KLM')
    expect(plateText('1234-bcd')).toContain('1234 BCD')
  })

  it('mostra les matrícules manuals tal com es van escriure', () => {
    expect(plateText('M1234AB')).toContain('M1234AB')
  })

  it('sense matrícula mostra el guió, mai un placeholder', () => {
    for (const empty of [undefined, null, '', '   ', ' - ']) {
      const html = plateText(empty)
      expect(html).toContain(DASH)
      expect(html).not.toMatch(/0000|XXX|1234 BCD/)
    }
  })
})
