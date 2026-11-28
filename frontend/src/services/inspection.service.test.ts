import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './http/client'
import { analyzeTread, correctionRequiredDetail, submitSidewallManual } from './inspection.service'

const photo = (name: string) => new File(['x'], name, { type: 'image/jpeg' })

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('analyzeTread', () => {
  it('rebutja menys de tres fotos sense cridar el backend', async () => {
    const fetchMock = mockFetch(200, {})
    await expect(analyzeTread([photo('inner.jpg'), photo('center.jpg')])).rejects.toMatchObject({
      code: 'INVALID_IMAGE_COUNT',
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('envia les tres fotos en ordre inner, center, outer', async () => {
    const fetchMock = mockFetch(200, { mock: false, filenames: [], result: {} })
    await analyzeTread([photo('inner.jpg'), photo('center.jpg'), photo('outer.jpg')])
    const body = fetchMock.mock.calls[0][1].body as FormData
    expect(body.getAll('files').map((file) => (file as File).name)).toEqual(['inner.jpg', 'center.jpg', 'outer.jpg'])
  })
})

describe('submitSidewallManual', () => {
  it('envia JSON a la ruta manual', async () => {
    const fetchMock = mockFetch(200, { mock: false, filename: null, result: {} })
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
