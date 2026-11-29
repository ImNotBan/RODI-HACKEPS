import { useEffect, useRef, useState } from 'react'
import { formatMm } from './format'

/** Valors que ja s'han comptat: la segona vegada que es mostren, apareixen directament. */
const seen = new Set<string>()

const DURATION_MS = 350
const easeOut = (t: number) => 1 - (1 - t) ** 3

/**
 * Xifra en mm que compta de 0 al valor (350 ms) la primera vegada que arriba.
 * `id` identifica la dada (p. ex. «DE-min»): si ja s'ha mostrat abans amb el mateix valor,
 * no torna a comptar. Amb prefers-reduced-motion, el valor apareix de cop.
 * Per a lectors de pantalla s'anuncia sempre el valor final.
 */
/** Edmon: `delayMs` espera l'escaneig de la roda abans de comptar. */
export function CountUpMm({ value, id, delayMs = 0 }: { value: number | null | undefined; id: string; delayMs?: number }) {
  const key = `${id}:${value}`
  const [shown, setShown] = useState<number | null | undefined>(() =>
    value == null || seen.has(key) || prefersReducedMotion() ? value : 0,
  )
  const raf = useRef(0)

  useEffect(() => {
    if (value == null || seen.has(key) || prefersReducedMotion()) {
      setShown(value)
      if (value != null) seen.add(key)
      return
    }
    seen.add(key)
    const start = performance.now() + delayMs
    const tick = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / DURATION_MS))
      setShown(Math.round(value * easeOut(t) * 100) / 100)
      if (t < 1) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [key, value, delayMs])

  return (
    <>
      <span aria-hidden>{formatMm(shown)}</span>
      <span className="sr-only">{formatMm(value)}</span>
    </>
  )
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
