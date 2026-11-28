import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './http/client'
import {
  analyzeDamages,
  analyzeSidewall,
  analyzeTread,
  correctionRequiredDetail,
  submitSidewallManual,
} from './inspection.service'

const photo = (name: string) => new File(['x'], name, { type: 'image/jpeg' })
const sidewallResult = {
  width_mm: 205,
  aspect_ratio: 55,
  construction: 'R',
  rim_inches: 16,
  load_index: 91,
  load_kg: 615,
  speed_index: 'V',
  speed_kmh: 240,
  dot_week: 34,
  dot_year: 2023,
  confidence: 0.96,
}
const treadResult = {
  inner_mm: 4.5,
  center_mm: 3.5,
  outer_mm: 2.5,
  minimum_mm: 2.5,
  status: 'replace',
  confidence: 0.9,
}

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('analyzeSidewall', () => {
  it('envia la fotografia al camp multipart file', async () => {
    const fetchMock = mockFetch(200, { mock: true, filename: 'sidewall.jpg', result: sidewallResult })

    await analyzeSidewall(photo('sidewall.jpg'))

    const [path, init] = fetchMock.mock.calls[0]
    expect(path).toBe('/api/analyze/sidewall')
    expect((init.body as FormData).get('file')).toMatchObject({ name: 'sidewall.jpg' })
  })
})

describe('analyzeTread', () => {
  it('rebutja menys de tres fotos sense cridar el backend', async () => {
    const fetchMock = mockFetch(200, {})
    await expect(analyzeTread([photo('inner.jpg'), photo('center.jpg')])).rejects.toMatchObject({
      code: 'INVALID_IMAGE_COUNT',
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('envia les tres fotos en ordre inner, center, outer', async () => {
    const fetchMock = mockFetch(200, {
      mock: false,
      filenames: ['inner.jpg', 'center.jpg', 'outer.jpg'],
      result: treadResult,
    })
    await analyzeTread([photo('inner.jpg'), photo('center.jpg'), photo('outer.jpg')])
    const body = fetchMock.mock.calls[0][1].body as FormData
    expect(body.getAll('files').map((file) => (file as File).name)).toEqual(['inner.jpg', 'center.jpg', 'outer.jpg'])
  })
})

describe('submitSidewallManual', () => {
  it('envia JSON a la ruta manual', async () => {
    const fetchMock = mockFetch(200, { mock: false, filename: null, result: sidewallResult })
    await submitSidewallManual({ values: { width_mm: '205' } })
    const [path, init] = fetchMock.mock.calls[0]
    expect(path).toBe('/api/analyze/sidewall/manual')
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual({ values: { width_mm: '205' } })
  })

  it('conserva readable_values i fields del 422 SIDEWALL_CORRECTION_REQUIRED', async () => {
    mockFetch(422, {
      detail: {
        code: 'SIDEWALL_CORRECTION_REQUIRED',
        message: 'Check and enter the marked sidewall fields.',
        readable_values: { width_mm: '205' },
        fields: [{ field: 'dot_date', message: 'Enter the final four digits of the DOT code.' }],
      },
    })
    const error = await submitSidewallManual({ values: { width_mm: '205' } }).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect(correctionRequiredDetail(error)).toEqual({
      code: 'SIDEWALL_CORRECTION_REQUIRED',
      message: 'Check and enter the marked sidewall fields.',
      readable_values: { width_mm: '205' },
      fields: [{ field: 'dot_date', message: 'Enter the final four digits of the DOT code.' }],
    })
  })

  it('correctionRequiredDetail ignora la resta d\'errors', () => {
    expect(correctionRequiredDetail(new ApiError('HTTP_404', 'Not Found', 404))).toBeNull()
    expect(correctionRequiredDetail(new Error('x'))).toBeNull()
  })
})

describe('analyzeDamages', () => {
  it('conserva l\'informe i el fotograma d\'evidència del backend', async () => {
    const fetchMock = mockFetch(200, {
      mock: false,
      filename: 'walkaround.mp4',
      result: [
        {
          id: 'damage-001',
          damage_type: 'scratch',
          location: 'front_bumper',
          severity: 'low',
          description: 'Ratllada visible.',
          evidence_available: true,
          evidence: { timestamp_seconds: 1.25, mime_type: 'image/jpeg', image_base64: '/9j/' },
          confidence: 0,
        },
      ],
      report: { overall_status: 'attention', summary: 'Revisió necessària.', recommendations: [] },
    })

    const response = await analyzeDamages(new File(['video'], 'walkaround.mp4', { type: 'video/mp4' }))

    const [path, init] = fetchMock.mock.calls[0]
    expect(path).toBe('/api/analyze/damages')
    expect((init.body as FormData).get('file')).toMatchObject({ name: 'walkaround.mp4' })
    expect(response.report.overall_status).toBe('attention')
    expect(response.result[0].evidence?.timestamp_seconds).toBe(1.25)
  })

  it('propaga el codi i l\'estat dels errors de vídeo del backend', async () => {
    mockFetch(503, {
      detail: {
        code: 'DAMAGE_ANALYSIS_UNAVAILABLE',
        message: 'Video analysis is unavailable.',
      },
    })

    await expect(
      analyzeDamages(new File(['video'], 'walkaround.mp4', { type: 'video/mp4' })),
    ).rejects.toMatchObject({ code: 'DAMAGE_ANALYSIS_UNAVAILABLE', status: 503 })
  })
})
