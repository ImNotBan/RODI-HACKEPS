// Edmon: textos de resum de la graella de rodes.
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { WheelView } from '../../store/selectors'
import { statusSummary, WheelGrid, wheelGridItems, worstStatus } from './WheelGrid'

describe('resum de rodes', () => {
  it('compta per estat, el més greu primer', () => {
    expect(statusSummary({ DE: 'correcte', DD: 'correcte', PE: 'planificar', PD: 'pendent' })).toBe(
      '1 per planificar · 2 correctes · 1 pendent',
    )
  })
  it("l'estat global és el més greu", () => {
    expect(worstStatus({ DE: 'correcte', DD: 'critic', PE: 'planificar', PD: 'pendent' })).toBe('critic')
    expect(worstStatus({ DE: 'pendent', DD: 'pendent', PE: 'pendent', PD: 'pendent' })).toBe('pendent')
  })
})

describe('errors de roda', () => {
  const tire = (failedZones: Record<string, string> = {}, mock = false) => ({
    tread: { minimum_mm: 4.5, status: 'ok', source: 'ai', failedZones, mock },
    sidewall: { source: 'ai', mock },
  }) as unknown as WheelView['tire']

  it('manté visible un resultat parcial encara que la petició HTTP hagi estat 200', () => {
    const views = {
      DE: { tire: tire({ center: 'Unreadable.' }), error: null },
      DD: { tire: tire(), error: null },
      PE: { tire: tire(), error: null },
      PD: { tire: tire(), error: null },
    }
    const items = wheelGridItems(views, { DE: 'pendent', DD: 'correcte', PE: 'correcte', PD: 'correcte' })
    expect(items.DE.error).toBe(true)
  })

  it('no amaga una reanàlisi fallida perquè hi hagi una mesura anterior', () => {
    const views = {
      DE: { tire: tire(), error: new Error('failed') },
      DD: { tire: tire(), error: null },
      PE: { tire: tire(), error: null },
      PD: { tire: tire(), error: null },
    } as unknown as Record<'DE' | 'DD' | 'PE' | 'PD', Pick<WheelView, 'tire' | 'error'>>
    const items = wheelGridItems(views, { DE: 'correcte', DD: 'correcte', PE: 'correcte', PD: 'correcte' })
    expect(items.DE).toMatchObject({ error: true, mm: 4.5 })

    const html = renderToStaticMarkup(createElement(WheelGrid, { items, onSelect: () => undefined }))
    expect(html).toContain('Davantera esquerra: Error d&#x27;anàlisi, 4,5 mm')
    expect(html).not.toContain('Davantera esquerra: Correcte, 4,5 mm, error')
  })

  it('marca de manera visible i accessible cada roda amb dades simulades', () => {
    const views = {
      DE: { tire: tire(), error: null },
      DD: { tire: tire(), error: null },
      PE: { tire: tire({}, true), error: null },
      PD: { tire: tire(), error: null },
    }
    const items = wheelGridItems(views, { DE: 'correcte', DD: 'correcte', PE: 'correcte', PD: 'correcte' })

    expect(items.PE.mock).toBe(true)
    const html = renderToStaticMarkup(createElement(WheelGrid, { items, onSelect: () => undefined }))
    expect(html).toContain('Posterior esquerra: Correcte, 4,5 mm, dades simulades')
    expect(html).toContain('>Simulat</span>')
  })
})
