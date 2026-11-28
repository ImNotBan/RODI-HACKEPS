import { describe, expect, it } from 'vitest'
import { CAPTURE_ASPECT, coverCrop, describeCameraError, fitFrame } from './camera-frame'

describe('coverCrop', () => {
  it('crops the sides of a landscape stream to the 3:4 frame', () => {
    expect(coverCrop(1920, 1080)).toEqual({ sx: 555, sy: 0, sw: 810, sh: 1080 })
  })

  it('crops top and bottom of a tall portrait stream', () => {
    // 1080 × 1920 (9:16) is taller than 3:4: keep the full width.
    expect(coverCrop(1080, 1920)).toEqual({ sx: 0, sy: 240, sw: 1080, sh: 1440 })
  })

  it('keeps a stream that already has the frame proportion', () => {
    expect(coverCrop(1440, 1920)).toEqual({ sx: 0, sy: 0, sw: 1440, sh: 1920 })
  })

  it('always returns a crop inside the source with the requested proportion', () => {
    for (const [w, h] of [
      [640, 480],
      [2560, 1920],
      [1920, 2560],
      [1001, 777],
    ]) {
      const crop = coverCrop(w, h)
      expect(crop.sx).toBeGreaterThanOrEqual(0)
      expect(crop.sy).toBeGreaterThanOrEqual(0)
      expect(crop.sx + crop.sw).toBeLessThanOrEqual(w)
      expect(crop.sy + crop.sh).toBeLessThanOrEqual(h)
      expect(crop.sw / crop.sh).toBeCloseTo(CAPTURE_ASPECT, 2)
    }
  })

  it('rejects empty sizes', () => {
    expect(() => coverCrop(0, 1080)).toThrow(RangeError)
  })
})

describe('fitFrame', () => {
  it('is limited by the width on a tall phone screen area', () => {
    expect(fitFrame(390, 600)).toEqual({ width: 390, height: 520 })
  })

  it('is limited by the height on a wide screen', () => {
    expect(fitFrame(1200, 600)).toEqual({ width: 450, height: 600 })
  })

  it('returns an empty frame before the area is measured', () => {
    expect(fitFrame(0, 0)).toEqual({ width: 0, height: 0 })
  })
})

describe('describeCameraError', () => {
  it('explains a denied permission and offers alternatives', () => {
    expect(describeCameraError({ name: 'NotAllowedError' })).toMatch(/permís/)
  })

  it('falls back to a generic message', () => {
    expect(describeCameraError(new Error('boom'))).toMatch(/No s'ha pogut obrir la càmera/)
  })
})
