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
  SidewallCorrectionRequiredDetail,
  SidewallManualRequest,
  SidewallManualResponse,
  TreadAnalysisResponse,
} from './api-types'
import { ApiError, request } from './http/client'

export interface CallOptions {
  signal?: AbortSignal
  timeoutMs?: number
}

/** Les pujades (sobretot el vídeo de 360°) necessiten més marge que les consultes. */
const UPLOAD_TIMEOUT_MS = 60_000

/**
 * docs/api.md · POST /api/analyze/tread: exactament tres imatges, en aquest ordre.
 * (A main encara diu «entre una i tres»; la versió de Wheel_Structure en demana tres ordenades.
 * Enviar-ne sempre tres funciona amb totes dues.)
 */
export const TREAD_ZONE_ORDER = ['inner', 'center', 'outer'] as const
export type TreadZoneKey = (typeof TREAD_ZONE_ORDER)[number]
export const TREAD_IMAGE_COUNT = TREAD_ZONE_ORDER.length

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

/** POST /api/analyze/tread: camp `files` repetit, tres imatges en ordre inner, center, outer. */
export function analyzeTread(files: readonly File[], options: CallOptions = {}): Promise<TreadAnalysisResponse> {
  // Es valida abans d'enviar amb el mateix codi i missatge que el backend (docs/api.md · Errors).
  if (files.length !== TREAD_IMAGE_COUNT) {
    return Promise.reject(
      new ApiError('INVALID_IMAGE_COUNT', 'Upload exactly three tread images in inner, center, outer order.'),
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

/**
 * POST /api/analyze/sidewall/manual: valida una correcció del flanc al servidor, que en
 * recalcula load_kg i speed_kmh. No desa res (docs/api.md · Operacions sense contracte HTTP).
 * Si falten camps, rebutja amb SIDEWALL_CORRECTION_REQUIRED (vegeu correctionRequiredDetail).
 */
export function submitSidewallManual(
  input: SidewallManualRequest,
  options: CallOptions = {},
): Promise<SidewallManualResponse> {
  return request<SidewallManualResponse>('/api/analyze/sidewall/manual', {
    method: 'POST',
    json: input,
    ...options,
  })
}

/** El detail del 422 SIDEWALL_CORRECTION_REQUIRED, o null si l'error és un altre. */
export function correctionRequiredDetail(error: unknown): SidewallCorrectionRequiredDetail | null {
  if (!(error instanceof ApiError) || error.code !== 'SIDEWALL_CORRECTION_REQUIRED' || !error.detail) return null
  const { readable_values, fields } = error.detail
  return {
    code: 'SIDEWALL_CORRECTION_REQUIRED',
    message: error.message,
    readable_values:
      typeof readable_values === 'object' && readable_values !== null
        ? (readable_values as SidewallCorrectionRequiredDetail['readable_values'])
        : {},
    fields: Array.isArray(fields) ? (fields as SidewallCorrectionRequiredDetail['fields']) : [],
  }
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
  submitSidewallManual,
  analyzeDamages,
}
