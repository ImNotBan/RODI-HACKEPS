/**
 * Servei d'inspecció: una funció per endpoint de docs/api.md.
 *
 * Les dades vénen sempre de l'API (ara simulada, amb mock: true). El frontend no té mocks propis.
 * Els noms dels camps multipart (file / files) són els de docs/api.md.
 */

import type {
  DamagesAnalysisResponse,
  HealthResponse,
  InspectionResult,
  SidewallAnalysisResponse,
  TreadAnalysisResponse,
} from './api-types'
import { ApiError, request } from './http/client'

export interface CallOptions {
  signal?: AbortSignal
  timeoutMs?: number
}

/** Les pujades (sobretot el vídeo de 360°) necessiten més marge que les consultes. */
const UPLOAD_TIMEOUT_MS = 60_000

/** docs/api.md · POST /api/analyze/tread: entre una i tres imatges. */
export const TREAD_MIN_IMAGES = 1
export const TREAD_MAX_IMAGES = 3

/** GET /api/health */
export function health(options: CallOptions = {}): Promise<HealthResponse> {
  return request<HealthResponse>('/api/health', options)
}

/** GET /api/mock/inspection: inspecció sintètica completa (desenvolupament). */
export function getMockInspection(options: CallOptions = {}): Promise<InspectionResult> {
  return request<InspectionResult>('/api/mock/inspection', options)
}

/** POST /api/analyze/sidewall: camp `file`, una imatge. */
export function analyzeSidewall(file: File, options: CallOptions = {}): Promise<SidewallAnalysisResponse> {
  const body = new FormData()
  body.append('file', file)
  return request<SidewallAnalysisResponse>('/api/analyze/sidewall', {
    method: 'POST',
    body,
    timeoutMs: UPLOAD_TIMEOUT_MS,
    ...options,
  })
}

/** POST /api/analyze/tread: camp `files` repetit, entre una i tres imatges. */
export function analyzeTread(files: readonly File[], options: CallOptions = {}): Promise<TreadAnalysisResponse> {
  // Es valida abans d'enviar amb el mateix codi i missatge que el backend (docs/api.md · Errors).
  if (files.length < TREAD_MIN_IMAGES || files.length > TREAD_MAX_IMAGES) {
    return Promise.reject(
      new ApiError('INVALID_IMAGE_COUNT', 'Upload between one and three tread images.'),
    )
  }
  const body = new FormData()
  for (const file of files) body.append('files', file)
  return request<TreadAnalysisResponse>('/api/analyze/tread', {
    method: 'POST',
    body,
    timeoutMs: UPLOAD_TIMEOUT_MS,
    ...options,
  })
}

/** POST /api/analyze/damages: camp `file`, una imatge o un vídeo. */
export function analyzeDamages(file: File, options: CallOptions = {}): Promise<DamagesAnalysisResponse> {
  const body = new FormData()
  body.append('file', file)
  return request<DamagesAnalysisResponse>('/api/analyze/damages', {
    method: 'POST',
    body,
    timeoutMs: UPLOAD_TIMEOUT_MS,
    ...options,
  })
}

export const inspectionService = {
  health,
  getMockInspection,
  analyzeSidewall,
  analyzeTread,
  analyzeDamages,
}
