import { useEffect, useState } from 'react'
import {
  ALIGNMENT_FRAME,
  grayFromRgba,
  measureTireAlignment,
  nextAlignmentState,
  tireGuideInFrame,
} from '../lib/tire-alignment'

/** Unes 6 comprovacions per segon: prou ràpid per guiar i gairebé sense cost. */
const CHECK_INTERVAL_MS = 160

/**
 * Indica si el pneumàtic sencer encaixa amb la guia del flanc mentre la càmera és en
 * directe (vegeu lib/tire-alignment). Quan `enabled` és fals, no analitza res i torna false.
 */
export function useTireAlignment(
  sampleFrame: (width: number, height: number) => ImageData | null,
  enabled: boolean,
): boolean {
  const [aligned, setAligned] = useState(false)

  useEffect(() => {
    if (!enabled) return
    const { width, height } = ALIGNMENT_FRAME
    const guide = tireGuideInFrame(width, height)
    let state = { aligned: false, streak: 0 }
    const timer = window.setInterval(() => {
      const image = sampleFrame(width, height)
      if (!image) return
      const hit = measureTireAlignment(grayFromRgba(image.data, width, height), guide).aligned
      const next = nextAlignmentState(state, hit)
      if (next.aligned !== state.aligned) setAligned(next.aligned)
      state = next
    }, CHECK_INTERVAL_MS)
    return () => {
      window.clearInterval(timer)
      setAligned(false)
    }
  }, [enabled, sampleFrame])

  return enabled && aligned
}
