/**
 * Estat d'una anàlisi: pending → processing → done | error.
 * Una instància per anàlisi (flanc, profunditat, danys...).
 *
 * Amaga si el backend respon de manera síncrona (com ara) o, en un futur, per cua:
 * la UI només veu aquests quatre estats.
 *
 * Ús:
 *   const sidewall = useProcessing<SidewallAnalysisResponse>()
 *   const response = await sidewall.run((signal) => analyzeSidewall(file, { signal }))
 *   if (response) setSidewallResult(wheel, { result: response.result, mock: response.mock })
 *
 * - Una nova crida a run() cancel·la l'anterior; un resultat endarrerit no sobreescriu el nou.
 * - Desmuntar el component cancel·la la petició en curs.
 * - Una cancel·lació no es mostra com a error: l'estat torna a pending.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { toApiError, type ApiError } from '../services/http/client'

export type ProcessingStatus = 'pending' | 'processing' | 'done' | 'error'

export interface Processing<T> {
  status: ProcessingStatus
  data: T | null
  error: ApiError | null
  /** Executa la tasca. Retorna les dades, o null si ha fallat o s'ha cancel·lat. */
  run: (task: (signal: AbortSignal) => Promise<T>) => Promise<T | null>
  cancel: () => void
  reset: () => void
}

interface ProcessingState<T> {
  status: ProcessingStatus
  data: T | null
  error: ApiError | null
}

const PENDING = { status: 'pending', data: null, error: null } as const

export function useProcessing<T>(): Processing<T> {
  const [state, setState] = useState<ProcessingState<T>>(PENDING)
  const controllerRef = useRef<AbortController | null>(null)

  const cancel = useCallback(() => {
    if (!controllerRef.current) return
    controllerRef.current.abort()
    controllerRef.current = null
    // La petició cancel·lada ja no actualitzarà l'estat (vegeu run), així que es torna a pending aquí.
    setState(PENDING)
  }, [])

  useEffect(() => cancel, [cancel])

  const run = useCallback(
    async (task: (signal: AbortSignal) => Promise<T>): Promise<T | null> => {
      cancel()
      const controller = new AbortController()
      controllerRef.current = controller
      setState({ status: 'processing', data: null, error: null })

      try {
        const data = await task(controller.signal)
        if (controllerRef.current !== controller) return null // superat per una altra crida
        controllerRef.current = null
        setState({ status: 'done', data, error: null })
        return data
      } catch (error) {
        if (controllerRef.current !== controller) return null
        controllerRef.current = null
        const apiError = toApiError(error)
        setState(
          apiError.code === 'ABORTED' ? PENDING : { status: 'error', data: null, error: apiError },
        )
        return null
      }
    },
    [cancel],
  )

  const reset = useCallback(() => {
    cancel()
    setState(PENDING)
  }, [cancel])

  return { ...state, run, cancel, reset }
}
