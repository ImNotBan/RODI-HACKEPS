import type { PlateAnalysisResponse } from './api-types'
import { request } from './http/client'
import { normalizePlate } from '../components/forms/validation'

export type PlateReading =
  | { ok: true; result: PlateAnalysisResponse }
  | { ok: false; message: string; mock: boolean }

/**
 * FR-09: failures are recoverable; the caller preserves manual input.
 * A simulated reading (`mock: true`) is never offered as a plate: it would end up in the report
 * as if it had been read from the photo. The worker types it instead.
 */
export async function readPlate(image: File, signal?: AbortSignal): Promise<PlateReading> {
  try {
    const body = new FormData()
    body.append('image', image)
    const result = await request<PlateAnalysisResponse>('/api/analyze/plate', { method: 'POST', body, signal })
    if (typeof result.mock !== 'boolean' || typeof result.confidence !== 'number' ||
        !Number.isFinite(result.confidence) || result.confidence < 0 || result.confidence > 1 ||
        (result.plate !== null && typeof result.plate !== 'string')) throw new Error('Invalid response')
    if (result.mock) return { ok: false, mock: true, message: 'La lectura automàtica de la matrícula encara no està disponible. Escriu-la a mà.' }
    const plate = normalizePlate(result.plate ?? '')
    if (!plate) return { ok: false, mock: result.mock, message: 'No s’ha llegit cap matrícula. Escriu-la a mà o torna a fer la foto.' }
    return { ok: true, result: { ...result, plate } }
  } catch {
    return { ok: false, mock: false, message: 'No s’ha pogut analitzar la foto. Escriu la matrícula a mà o torna-ho a provar.' }
  }
}
