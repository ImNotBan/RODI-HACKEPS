import { describe, expect, it } from 'vitest'
import {
  ALIGNMENT_FRAME,
  grayFromRgba,
  measureTireAlignment,
  nextAlignmentState,
  tireGuideInFrame,
  type GrayFrame,
} from './tire-alignment'

const { width: W, height: H } = ALIGNMENT_FRAME
const guide = tireGuideInFrame(W, H)

/** Soroll determinista, com el gra d'una càmera. */
function noise(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return (state / 2 ** 32 - 0.5) * 16
  }
}

interface Scene {
  cx?: number
  cy?: number
  r?: number
  /** Passos de roda: la part de dalt tan fosca com la goma (sense vora). */
  arch?: boolean
  /** Terra gris sota la roda. */
  ground?: boolean
  /** Pas de roda fosc que amaga tota la meitat de dalt (la vora visible és la del pas). */
  deepArch?: boolean
}

/** Pneumàtic sintètic: goma fosca, llanta clara i fons gris. */
function tireScene({
  cx = guide.cx,
  cy = guide.cy,
  r = guide.r,
  arch = false,
  ground = false,
  deepArch = false,
}: Scene = {}): GrayFrame {
  const random = noise(7)
  const data = new Uint8Array(W * H)
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const d = Math.hypot(x - cx, y - cy)
      let value = 165
      if (ground && y > cy + r * 0.9) value = 110
      if (arch && y < cy - r * 0.7) value = 35
      if (deepArch && y <= cy && d <= r * 1.12) value = 30
      if (d <= r) value = 32
      if (d <= r * 0.64) value = 195
      data[y * W + x] = Math.max(0, Math.min(255, Math.round(value + random())))
    }
  }
  return { data, width: W, height: H }
}

describe('measureTireAlignment', () => {
  it('is aligned when the tire edge is on the guide circle', () => {
    const result = measureTireAlignment(tireScene(), guide)
    expect(result.aligned).toBe(true)
    expect(result.radiusRatio).toBeCloseTo(1, 1)
    expect(result.centerOffset).toBeLessThan(0.03)
  })

  it('stays aligned with the wheel arch above and the ground below', () => {
    expect(measureTireAlignment(tireScene({ arch: true, ground: true }), guide).aligned).toBe(true)
  })

  it('stays aligned when the wheel arch hides the whole top half', () => {
    const result = measureTireAlignment(tireScene({ deepArch: true, ground: true }), guide)
    expect(result.aligned).toBe(true)
    expect(result.radiusRatio).toBeCloseTo(1, 1)
  })

  it('does not take the wheel arch for the tire when the tire is too far', () => {
    expect(measureTireAlignment(tireScene({ deepArch: true, r: guide.r * 0.75 }), guide).aligned).toBe(false)
  })

  it('accepts a small framing error', () => {
    const scene = tireScene({ cx: guide.cx + guide.r * 0.04, r: guide.r * 1.04 })
    expect(measureTireAlignment(scene, guide).aligned).toBe(true)
  })

  it('is not aligned when the tire is too far (too small)', () => {
    expect(measureTireAlignment(tireScene({ r: guide.r * 0.7 }), guide).aligned).toBe(false)
  })

  it('is not aligned when the tire is too close (too big)', () => {
    expect(measureTireAlignment(tireScene({ r: guide.r * 1.35 }), guide).aligned).toBe(false)
  })

  it('is not aligned when the tire is off-centre', () => {
    expect(measureTireAlignment(tireScene({ cx: guide.cx + guide.r * 0.2 }), guide).aligned).toBe(false)
    expect(measureTireAlignment(tireScene({ cy: guide.cy - guide.r * 0.2 }), guide).aligned).toBe(false)
  })

  it('is not aligned on a plain or noisy image', () => {
    const plain = { data: new Uint8Array(W * H).fill(128), width: W, height: H }
    expect(measureTireAlignment(plain, guide).aligned).toBe(false)
    const random = noise(3)
    const speckle = { data: Uint8Array.from({ length: W * H }, () => 128 + random() * 8), width: W, height: H }
    expect(measureTireAlignment(speckle, guide).aligned).toBe(false)
  })
})

describe('tireGuideInFrame', () => {
  it('scales the viewBox guide to the analysed frame', () => {
    expect(tireGuideInFrame(150, 200)).toEqual({ cx: 75, cy: 100, r: 66 })
  })
})

describe('grayFromRgba', () => {
  it('converts canvas pixels to luma', () => {
    const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255])
    expect(Array.from(grayFromRgba(rgba, 3, 1).data)).toEqual([255, 0, 76])
  })
})

describe('nextAlignmentState', () => {
  it('turns green after two hits and back after three misses', () => {
    let state = { aligned: false, streak: 0 }
    state = nextAlignmentState(state, true)
    expect(state.aligned).toBe(false)
    state = nextAlignmentState(state, true)
    expect(state.aligned).toBe(true)
    state = nextAlignmentState(state, false)
    state = nextAlignmentState(state, false)
    expect(state.aligned).toBe(true)
    state = nextAlignmentState(state, false)
    expect(state.aligned).toBe(false)
  })

  it('restarts the count when a result goes back to the current state', () => {
    let state = { aligned: false, streak: 0 }
    state = nextAlignmentState(state, true)
    state = nextAlignmentState(state, false)
    state = nextAlignmentState(state, true)
    expect(state.aligned).toBe(false)
  })
})
