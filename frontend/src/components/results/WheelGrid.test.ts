// Edmon: textos de resum de la graella de rodes.
import { describe, expect, it } from 'vitest'
import { statusSummary, worstStatus } from './WheelGrid'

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
