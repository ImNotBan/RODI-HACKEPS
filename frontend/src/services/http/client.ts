/**
 * Client HTTP mínim per a l'API de Rodi Vision.
 *
 * - Només rutes relatives /api/...: en desenvolupament les serveix el proxy de Vite (vite.config.ts).
 * - Temps límit amb AbortController.
 * - Tots els errors es normalitzen a ApiError amb la forma { code, message } de docs/api.md.
 */

import type { DocumentedApiErrorCode } from '../api-types'

/**
 * Codis generats al frontend quan el backend no retorna un error documentat.
 * No formen part del contracte del backend.
 */
export type ClientErrorCode =
  | 'NETWORK_ERROR' // sense connexió o backend aturat
  | 'TIMEOUT' // s'ha superat el temps límit
  | 'ABORTED' // cancel·lat per qui ha fet la crida
  | 'VALIDATION_ERROR' // 422 de validació automàtica de FastAPI (detail és una llista)
  | 'INVALID_RESPONSE' // la resposta no és JSON vàlid
  | 'INVALID_PATH' // error de programació: ruta no relativa a /api/
  | 'UNKNOWN_ERROR' // qualsevol altra excepció
  | `HTTP_${number}` // error HTTP sense cos documentat

export type ApiErrorCode = DocumentedApiErrorCode | ClientErrorCode | (string & {})

export class ApiError extends Error {
  readonly code: ApiErrorCode
  /** Estat HTTP, o null si la petició no ha arribat a tenir resposta. */
  readonly status: number | null
  /**
   * Objecte `detail` complet del backend, quan n'hi ha. Alguns errors hi afegeixen camps
   * (p. ex. SIDEWALL_CORRECTION_REQUIRED porta readable_values i fields).
   */
  readonly detail: Readonly<Record<string, unknown>> | null

  constructor(
    code: ApiErrorCode,
    message: string,
    status: number | null = null,
    detail: Readonly<Record<string, unknown>> | null = null,
  ) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.detail = detail
  }

  /** Forma { code, message } del backend, útil per mostrar o registrar l'error. */
  toJSON(): { code: string; message: string } {
    return { code: this.code, message: this.message }
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

/** Converteix qualsevol error en ApiError. */
export function toApiError(error: unknown): ApiError {
  if (isApiError(error)) return error
  const message = error instanceof Error ? error.message : 'Unexpected error.'
  return new ApiError('UNKNOWN_ERROR', message)
}

export const DEFAULT_TIMEOUT_MS = 15_000

export interface RequestOptions {
  method?: 'GET' | 'POST'
  /** FormData per a multipart; el navegador hi posa el Content-Type amb el boundary. */
  body?: FormData
  /** Cos JSON (alternativa a body). S'envia amb Content-Type: application/json. */
  json?: unknown
  timeoutMs?: number
  /** Senyal extern per cancel·lar (canvi de pantalla, nova captura...). */
  signal?: AbortSignal
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!path.startsWith('/api/')) {
    throw new ApiError('INVALID_PATH', `API paths must be relative and start with /api/: ${path}`)
  }

  const { method = 'GET', body, json, timeoutMs = DEFAULT_TIMEOUT_MS, signal } = options
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (json !== undefined) headers['Content-Type'] = 'application/json'
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  // Es combinen manualment per no dependre d'AbortSignal.any (navegadors mòbils antics).
  const onExternalAbort = () => controller.abort()
  if (signal?.aborted) controller.abort()
  else signal?.addEventListener('abort', onExternalAbort, { once: true })

  try {
    let response: Response
    try {
      response = await fetch(path, {
        method,
        body: json !== undefined ? JSON.stringify(json) : body,
        headers,
        signal: controller.signal,
      })
    } catch (error) {
      if (timedOut) throw new ApiError('TIMEOUT', `The request took longer than ${timeoutMs} ms.`)
      if (controller.signal.aborted) throw new ApiError('ABORTED', 'The request was cancelled.')
      throw new ApiError('NETWORK_ERROR', error instanceof Error ? error.message : 'Network error.')
    }

    const payload = await readJson(response)

    if (!response.ok) throw errorFromResponse(response.status, payload)
    if (payload === undefined) {
      throw new ApiError('INVALID_RESPONSE', 'The server returned an empty or non-JSON response.', response.status)
    }
    return payload as T
  } catch (error) {
    // Un temps límit o una cancel·lació durant la lectura del cos també es normalitzen.
    if (!isApiError(error) && timedOut) {
      throw new ApiError('TIMEOUT', `The request took longer than ${timeoutMs} ms.`)
    }
    if (!isApiError(error) && controller.signal.aborted) {
      throw new ApiError('ABORTED', 'The request was cancelled.')
    }
    throw toApiError(error)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onExternalAbort)
  }
}

/** Retorna el JSON del cos, o undefined si no n'hi ha o no és vàlid. */
async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function errorFromResponse(status: number, payload: unknown): ApiError {
  const detail = isRecord(payload) ? payload.detail : undefined

  // Format documentat a docs/api.md: { detail: { code, message } }
  if (isRecord(detail) && typeof detail.code === 'string' && typeof detail.message === 'string') {
    return new ApiError(detail.code, detail.message, status, detail)
  }

  // Validació automàtica de FastAPI: { detail: [{ loc, msg, type }, ...] }
  if (Array.isArray(detail)) {
    const first = detail.find(isRecord)
    const message = first && typeof first.msg === 'string' ? first.msg : 'Invalid request.'
    return new ApiError('VALIDATION_ERROR', message, status)
  }

  // HTTPException amb detail de text, o qualsevol altre error sense cos documentat.
  const message = typeof detail === 'string' ? detail : `HTTP error ${status}.`
  return new ApiError(`HTTP_${status}`, message, status)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
