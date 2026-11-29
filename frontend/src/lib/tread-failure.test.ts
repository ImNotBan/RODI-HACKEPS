import { describe, expect, it } from 'vitest'
import { treadFailure, treadFailures, zoneFailures } from './tread-failure'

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

  it('conserva la zona quan una foto supera la mida màxima', () => {
    expect(treadFailure({
      code: 'TREAD_IMAGE_TOO_LARGE',
      message: 'center: Upload a tread photo no larger than 15 MB.',
    })).toEqual({
      zone: 'center',
      advice: expect.stringMatching(/massa gran/),
    })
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

describe('treadFailures', () => {
  it('lists every failing zone from detail.zones, in tread order', () => {
    const failures = treadFailures({
      code: 'TREAD_ANALYSIS_FAILED',
      message: 'inner: Tread surface edge is not visible on both sides of the coin.; outer: No readable coin ring detected.',
      detail: {
        zones: {
          outer: 'No readable coin ring detected.',
          inner: 'Tread surface edge is not visible on both sides of the coin.',
        },
      },
    })
    expect(failures.map((failure) => failure.zone)).toEqual(['inner', 'outer'])
    expect(failures[0].advice).toMatch(/vora de la goma/)
    expect(failures[1].advice).toMatch(/vora daurada/)
  })

  it('falls back to the message when the backend sends no zones', () => {
    expect(
      treadFailures({ code: 'TREAD_ANALYSIS_FAILED', message: 'center: No readable coin ring detected.' }),
    ).toEqual([{ zone: 'center', advice: expect.stringMatching(/vora daurada/) }])
  })

  it('is empty for other errors', () => {
    expect(treadFailures({ code: 'TIMEOUT', message: 'slow' })).toEqual([])
  })
})

describe('zoneFailures', () => {
  it('turns a partial result into advice per missing zone', () => {
    expect(zoneFailures({ outer: 'No readable coin ring detected.', inner: 'Tread surface edge is not visible on both sides of the coin.' })).toEqual([
      { zone: 'inner', advice: expect.stringMatching(/vora de la goma/) },
      { zone: 'outer', advice: expect.stringMatching(/vora daurada/) },
    ])
  })

  it('is empty without failed zones', () => {
    expect(zoneFailures({})).toEqual([])
    expect(zoneFailures(undefined)).toEqual([])
  })
})
