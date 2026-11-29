import { beforeEach, describe, expect, it, vi } from 'vitest'

// Emmagatzematge en memòria abans d'importar els stores persistits (entorn Node, sense sessionStorage).
vi.hoisted(() => {
  const memory = () => {
    const data = new Map<string, string>()
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
      clear: () => data.clear(),
      key: (index: number) => [...data.keys()][index] ?? null,
      get length() {
        return data.size
      },
    }
  }
  Object.assign(globalThis, { sessionStorage: memory(), localStorage: memory() })
})

import type { SidewallAnalysisResponse, SidewallResult, TreadResult } from '../services/api-types'
import { ApiError } from '../services/http/client'
import * as service from '../services/inspection.service'
import { DAMAGES_TIMEOUT_MS, MAX_CONCURRENCY, useAnalysisQueue } from './analysis-queue.store'
import { useInspectionStore, type SidewallCorrection, type TreadCorrection } from './inspection.store'

vi.mock('../services/inspection.service', () => ({
  analyzeSidewall: vi.fn(),
  analyzeTread: vi.fn(),
  analyzeDamages: vi.fn(),
}))

// Resultats amb la forma del contracte (backend/app/fixtures/inspection.json); només per a la prova.
const SIDEWALL: SidewallResult = {
  width_mm: 205, aspect_ratio: 55, construction: 'R', rim_inches: 16, load_index: 91, load_kg: 615,
  speed_index: 'V', speed_kmh: 240, dot_week: 34, dot_year: 2023, confidence: 0.96,
}
const TREAD: TreadResult = {
  inner_mm: 4.7, center_mm: 4.8, outer_mm: 4.6, minimum_mm: 4.6, status: 'ok', confidence: 0.91,
}
const SIDEWALL_CORRECTION: SidewallCorrection = {
  width_mm: 225,
  aspect_ratio: 45,
  construction: 'R',
  rim_inches: 18,
  load_index: 95,
  load_kg: 690,
  speed_index: 'W',
  speed_kmh: 270,
  dot_week: 12,
  dot_year: 2025,
}
const TREAD_CORRECTION: TreadCorrection = { inner_mm: 5.2, center_mm: 5.1, outer_mm: 5 }
const PARTIAL_TREAD: TreadResult = {
  inner_mm: 4.7,
  center_mm: null,
  outer_mm: 4.6,
  minimum_mm: 4.6,
  status: 'ok',
  confidence: 0.78,
  failed_zones: { center: 'No readable coin ring detected.' },
}

interface Call {
  signal: AbortSignal
  resolve: (value: unknown) => void
  reject: (error: unknown) => void
}

/** Cada crida al servei queda pendent fins que la prova la resol; l'abort la rebutja com el client real. */
function deferredMock(fn: unknown): Call[] {
  const calls: Call[] = []
  vi.mocked(fn as (...args: unknown[]) => Promise<unknown>).mockImplementation((...args: unknown[]) => {
    const { signal } = args[1] as { signal: AbortSignal }
    return new Promise((resolve, reject) => {
      calls.push({ signal, resolve, reject })
      signal.addEventListener('abort', () => reject(new ApiError('ABORTED', 'The request was cancelled.')))
    })
  })
  return calls
}

const photo = (name = 'p.jpg') => new File(['x'], name, { type: 'image/jpeg' })
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
const queue = () => useAnalysisQueue.getState()
const inspection = () => useInspectionStore.getState()

let sidewallCalls: Call[]
let treadCalls: Call[]
let damagesCalls: Call[]

beforeEach(() => {
  vi.clearAllMocks()
  sidewallCalls = deferredMock(service.analyzeSidewall)
  treadCalls = deferredMock(service.analyzeTread)
  damagesCalls = deferredMock(service.analyzeDamages)
  inspection().startInspection() // també buida la cua
})

describe('analysis queue', () => {
  it('envia la foto en encuar-la i desa el resultat amb la marca mock', async () => {
    queue().enqueueSidewall('DE', photo())
    expect(queue().jobs['DE:sidewall']?.status).toBe('processing')
    expect(sidewallCalls).toHaveLength(1)

    sidewallCalls[0].resolve({ mock: true, filename: 'p.jpg', result: SIDEWALL } satisfies SidewallAnalysisResponse)
    await flush()

    expect(queue().jobs['DE:sidewall']).toMatchObject({ status: 'done', files: [] })
    expect(inspection().wheels.DE.sidewall).toEqual({ result: SIDEWALL, mock: true })
  })

  it(`no passa de ${MAX_CONCURRENCY} peticions alhora i avança per ordre d'arribada`, async () => {
    queue().enqueueSidewall('DE', photo())
    queue().enqueueSidewall('DD', photo())
    queue().enqueueTread('DE', [photo('inner.jpg'), photo('center.jpg'), photo('outer.jpg')])
    expect(sidewallCalls).toHaveLength(2)
    expect(treadCalls).toHaveLength(0)
    expect(queue().jobs['DE:tread']?.status).toBe('pending')

    sidewallCalls[0].resolve({ mock: true, filename: 'p.jpg', result: SIDEWALL })
    await flush()

    expect(treadCalls).toHaveLength(1)
    expect(vi.mocked(service.analyzeTread).mock.calls[0][0].map((f) => f.name)).toEqual(['inner.jpg', 'center.jpg', 'outer.jpg'])
    treadCalls[0].resolve({ mock: true, filenames: ['inner.jpg', 'center.jpg', 'outer.jpg'], result: TREAD })
    await flush()
    expect(inspection().wheels.DE.tread?.result.minimum_mm).toBe(4.6)
  })

  it('conserva només en memòria les tres fotos quan el dibuix és parcial', async () => {
    const shots = [photo('inner.jpg'), photo('center.jpg'), photo('outer.jpg')]
    queue().enqueueTread('PE', shots)

    treadCalls[0].resolve({
      mock: false,
      filenames: ['inner.jpg', 'center.jpg', 'outer.jpg'],
      result: PARTIAL_TREAD,
    })
    await flush()

    expect(queue().jobs['PE:tread']).toMatchObject({ status: 'done' })
    expect(queue().jobs['PE:tread']?.files.map((file) => file.name)).toEqual([
      'inner.jpg',
      'center.jpg',
      'outer.jpg',
    ])
    expect(inspection().wheels.PE.tread?.result.failed_zones).toEqual(PARTIAL_TREAD.failed_zones)
  })

  it('repetir la foto cancel·la la feina anterior i ignora la seva resposta', async () => {
    queue().enqueueSidewall('PE', photo('old.jpg'))
    sidewallCalls[0].resolve({ mock: true, filename: 'old.jpg', result: SIDEWALL })
    await flush()
    expect(inspection().wheels.PE.sidewall).not.toBeNull()

    queue().enqueueSidewall('PE', photo('retake1.jpg'))
    // El darrer resultat bo es conserva fins que n'arriba un de nou.
    expect(inspection().wheels.PE.sidewall?.result.width_mm).toBe(205)
    queue().enqueueSidewall('PE', photo('retake2.jpg'))
    expect(sidewallCalls[1].signal.aborted).toBe(true)

    sidewallCalls[1].resolve({ mock: true, filename: 'retake1.jpg', result: { ...SIDEWALL, width_mm: 999 } })
    sidewallCalls[2].resolve({ mock: true, filename: 'retake2.jpg', result: SIDEWALL })
    await flush()
    expect(inspection().wheels.PE.sidewall?.result.width_mm).toBe(205)
  })

  it('una resposta que ignora l\'abort no pot sobreescriure la captura més nova', async () => {
    let resolveOld!: (value: SidewallAnalysisResponse) => void
    let resolveNew!: (value: SidewallAnalysisResponse) => void
    vi.mocked(service.analyzeSidewall)
      .mockReset()
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve }))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveNew = resolve }))

    queue().enqueueSidewall('PE', photo('old.jpg'))
    queue().enqueueSidewall('PE', photo('new.jpg'))

    resolveNew({ mock: false, filename: 'new.jpg', result: SIDEWALL })
    await flush()
    expect(inspection().wheels.PE.sidewall?.result.width_mm).toBe(205)

    resolveOld({ mock: false, filename: 'old.jpg', result: { ...SIDEWALL, width_mm: 999 } })
    await flush()
    expect(inspection().wheels.PE.sidewall?.result.width_mm).toBe(205)
  })

  it("una resposta tardana d'una inspecció anterior no escriu encara que ignori l'abort", async () => {
    let resolveOld!: (value: SidewallAnalysisResponse) => void
    vi.mocked(service.analyzeSidewall)
      .mockReset()
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve }))

    queue().enqueueSidewall('DE', photo('old-inspection.jpg'))
    inspection().startInspection()
    expect(queue().jobs).toEqual({})

    resolveOld({ mock: false, filename: 'old-inspection.jpg', result: SIDEWALL })
    await flush()
    expect(inspection().wheels.DE.sidewall).toBeNull()
    expect(queue().jobs).toEqual({})
  })

  it('una captura nova elimina només la correcció manual del mateix bloc', () => {
    inspection().setSidewallCorrection('DE', SIDEWALL_CORRECTION)
    inspection().setTreadCorrection('DE', TREAD_CORRECTION)
    inspection().setSidewallResult('DE', { result: SIDEWALL, mock: false })

    queue().enqueueSidewall('DE', photo('new-sidewall.jpg'))

    expect(inspection().wheels.DE.sidewallCorrection).toBeNull()
    expect(inspection().wheels.DE.treadCorrection).toEqual(TREAD_CORRECTION)
    expect(inspection().wheels.DE.sidewall?.result).toEqual(SIDEWALL)
  })

  it('una captura nova del dibuix conserva la correcció del flanc', () => {
    inspection().setSidewallCorrection('DD', SIDEWALL_CORRECTION)
    inspection().setTreadCorrection('DD', TREAD_CORRECTION)

    queue().enqueueTread('DD', [photo('inner.jpg'), photo('center.jpg'), photo('outer.jpg')])

    expect(inspection().wheels.DD.sidewallCorrection).toEqual(SIDEWALL_CORRECTION)
    expect(inspection().wheels.DD.treadCorrection).toBeNull()
  })

  it('retry i una captura de danys no eliminen correccions manuals', async () => {
    queue().enqueueSidewall('PD', photo())
    sidewallCalls[0].reject(new ApiError('UNSUPPORTED_MEDIA_TYPE', 'bad', 415))
    await flush()
    inspection().setSidewallCorrection('PD', SIDEWALL_CORRECTION)
    inspection().setTreadCorrection('PD', TREAD_CORRECTION)

    queue().retry('PD:sidewall')
    expect(inspection().wheels.PD.sidewallCorrection).toEqual(SIDEWALL_CORRECTION)
    queue().enqueueDamages(new File(['v'], 'walk.mp4', { type: 'video/mp4' }))
    expect(inspection().wheels.PD.sidewallCorrection).toEqual(SIDEWALL_CORRECTION)
    expect(inspection().wheels.PD.treadCorrection).toEqual(TREAD_CORRECTION)
  })

  it('reintenta una vegada els errors transitoris i després queda en error', async () => {
    queue().enqueueSidewall('PD', photo())
    sidewallCalls[0].reject(new ApiError('NETWORK_ERROR', 'offline'))
    await flush()
    expect(sidewallCalls).toHaveLength(2) // reintent automàtic

    sidewallCalls[1].reject(new ApiError('TIMEOUT', 'slow'))
    await flush()
    expect(sidewallCalls).toHaveLength(2)
    expect(queue().jobs['PD:sidewall']).toMatchObject({ status: 'error', attempts: 2 })
    expect(queue().jobs['PD:sidewall']?.files).toHaveLength(1) // es conserva per al retry

    const failedToken = queue().jobs['PD:sidewall']?.token
    queue().retry('PD:sidewall')
    expect(queue().jobs['PD:sidewall']?.token).not.toBe(failedToken)
    expect(sidewallCalls).toHaveLength(3)
    sidewallCalls[2].resolve({ mock: true, filename: 'p.jpg', result: SIDEWALL })
    await flush()
    expect(queue().jobs['PD:sidewall']?.status).toBe('done')
  })

  it('si el reenviament falla, es conserva el darrer resultat bo', async () => {
    const shots = [photo('inner.jpg'), photo('center.jpg'), photo('outer.jpg')]
    queue().enqueueTread('DD', shots)
    treadCalls[0].resolve({ mock: true, filenames: ['inner.jpg', 'center.jpg', 'outer.jpg'], result: TREAD })
    await flush()

    queue().enqueueTread('DD', [shots[0], photo('center-2.jpg'), shots[2]]) // «Repetir centre»
    treadCalls[1].reject(new ApiError('TREAD_ANALYSIS_FAILED', 'No readable calibrated probe found.', 422))
    await flush()

    expect(queue().jobs['DD:tread']?.status).toBe('error')
    expect(inspection().wheels.DD.tread?.result).toEqual(TREAD)
  })

  it('no reintenta els errors documentats del backend', async () => {
    queue().enqueueSidewall('DD', photo())
    sidewallCalls[0].reject(new ApiError('UNSUPPORTED_MEDIA_TYPE', 'Upload an image.', 415))
    await flush()
    expect(sidewallCalls).toHaveLength(1)
    expect(queue().jobs['DD:sidewall']?.error?.code).toBe('UNSUPPORTED_MEDIA_TYPE')
  })

  it('no torna a pujar automàticament un vídeo que supera el temps límit', async () => {
    queue().enqueueDamages(new File(['v'], 'walk.mp4', { type: 'video/mp4' }))
    damagesCalls[0].reject(new ApiError('TIMEOUT', 'slow'))
    await flush()

    expect(damagesCalls).toHaveLength(1)
    expect(queue().jobs.damages).toMatchObject({ status: 'error', attempts: 1 })
  })

  it('no reintenta SIDEWALL_CORRECTION_REQUIRED i en conserva el detail', async () => {
    queue().enqueueSidewall('DE', photo())
    const detail = {
      code: 'SIDEWALL_CORRECTION_REQUIRED',
      message: 'Check and enter the marked sidewall fields.',
      readable_values: { width_mm: '205' },
      fields: [{ field: 'dot_date', message: 'Enter the DOT.' }],
    }
    sidewallCalls[0].reject(new ApiError(detail.code, detail.message, 422, detail))
    await flush()
    expect(sidewallCalls).toHaveLength(1)
    expect(queue().jobs['DE:sidewall']?.error?.detail).toEqual(detail)
  })

  it('una inspecció nova buida la cua i descarta resultats endarrerits', async () => {
    queue().enqueueDamages(new File(['v'], 'walk.mp4', { type: 'video/mp4' }))
    expect(vi.mocked(service.analyzeDamages).mock.calls[0][1]).toMatchObject({ timeoutMs: DAMAGES_TIMEOUT_MS })

    inspection().startInspection()
    expect(queue().jobs).toEqual({})
    expect(damagesCalls[0].signal.aborted).toBe(true)

    damagesCalls[0].resolve({ mock: true, filename: 'walk.mp4', result: [] })
    await flush()
    expect(inspection().damages).toBeNull()
  })
})
