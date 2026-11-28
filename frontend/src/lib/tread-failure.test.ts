import { describe, expect, it } from 'vitest'
import { treadFailure } from './tread-failure'

describe('treadFailure', () => {
  it('extracts the failing zone and translates the reason', () => {
    expect(
      treadFailure({
        code: 'TREAD_ANALYSIS_FAILED',
        message: 'center: Tread surface edge is not visible on both sides of the coin.',
      }),
    ).toEqual({
      zone: 'center',
      advice: expect.stringMatching(/vora de la goma a banda i banda/),
    })
  })

  it('recognises a missing coin', () => {
    const failure = treadFailure({
      code: 'TREAD_ANALYSIS_FAILED',
      message: 'inner: No one-euro coin circle detected; crop closer and avoid glare.',
    })
    expect(failure?.zone).toBe('inner')
    expect(failure?.advice).toMatch(/No es troba la moneda/)
  })

  it('handles an image that cannot be decoded', () => {
    const failure = treadFailure({ code: 'INVALID_TREAD_IMAGE', message: 'outer: image_bytes are not a supported image' })
    expect(failure).toEqual({ zone: 'outer', advice: expect.stringMatching(/no s'ha pogut obrir/) })
  })

  it('keeps an unknown reason as it is', () => {
    expect(treadFailure({ code: 'TREAD_ANALYSIS_FAILED', message: 'outer: something new' })).toEqual({
      zone: 'outer',
      advice: 'something new',
    })
  })

  it('ignores errors that are not about the tread analysis', () => {
    expect(treadFailure({ code: 'NETWORK_ERROR', message: 'offline' })).toBeNull()
    expect(treadFailure(null)).toBeNull()
  })
})
