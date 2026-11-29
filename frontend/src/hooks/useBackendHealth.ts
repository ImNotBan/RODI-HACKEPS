/**
 * Comprova que el backend respon (GET /api/health) en entrar a la pantalla, quan el dispositiu
 * torna a tenir xarxa i quan es demana amb retry(). Serveix per avisar abans de començar,
 * en lloc de descobrir-ho foto a foto amb errors de connexió.
 */

import { useCallback, useEffect, useState } from 'react'
import { health } from '../services/inspection.service'

export type BackendHealth = 'checking' | 'ok' | 'down'

/** Curt: només és una comprovació, no ha de fer esperar la portada. */
const HEALTH_TIMEOUT_MS = 4_000

export function useBackendHealth(): { status: BackendHealth; retry: () => void } {
  const [status, setStatus] = useState<BackendHealth>('checking')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setStatus('checking')
    health({ signal: controller.signal, timeoutMs: HEALTH_TIMEOUT_MS })
      .then((response) => setStatus(response.status === 'ok' ? 'ok' : 'down'))
      .catch(() => {
        if (!controller.signal.aborted) setStatus('down')
      })
    return () => controller.abort()
  }, [attempt])

  const retry = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    const markOffline = () => setStatus('down')
    window.addEventListener('online', retry)
    window.addEventListener('offline', markOffline)
    return () => {
      window.removeEventListener('online', retry)
      window.removeEventListener('offline', markOffline)
    }
  }, [retry])

  return { status, retry }
}
