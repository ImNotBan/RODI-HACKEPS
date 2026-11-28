import { describe, expect, it } from 'vitest'
import {
  CAPTURE_ASPECT,
  coverCrop,
  describeCameraError,
  fitFrame,
  guideRotation,
  nextRubberSide,
  quarterTurnsToBottom,
  rotatedSize,
} from './camera-frame'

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

describe('rubber side helpers', () => {
  it('cycles the guide a quarter turn at a time', () => {
    expect(nextRubberSide('bottom')).toBe('left')
    expect(nextRubberSide('right')).toBe('bottom')
  })

  it('rotates the photo clockwise until the rubber is at the bottom', () => {
    expect(quarterTurnsToBottom('bottom')).toBe(0)
    // Rubber on the right: one clockwise quarter turn moves the right edge to the bottom.
    expect(quarterTurnsToBottom('right')).toBe(1)
    expect(quarterTurnsToBottom('top')).toBe(2)
    expect(quarterTurnsToBottom('left')).toBe(3)
  })

  it('draws the guide so its rubber matches the chosen side', () => {
    // The guide is drawn with the rubber at the bottom; SVG rotations are clockwise.
    expect(guideRotation('bottom')).toBe(0)
    expect(guideRotation('right')).toBe(-90)
    expect(guideRotation('left')).toBe(90)
  })

  it('swaps width and height on a quarter turn', () => {
    expect(rotatedSize(1920, 2560, 1)).toEqual({ width: 2560, height: 1920 })
    expect(rotatedSize(1920, 2560, 2)).toEqual({ width: 1920, height: 2560 })
  })
})
