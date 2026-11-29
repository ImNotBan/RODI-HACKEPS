import { afterEach, describe, expect, it, vi } from 'vitest'
import { isSpanishPlate, normalizePlate, validateVehicle } from '../components/forms/validation'
import { readPlate } from './plate.service'

afterEach(() => vi.unstubAllGlobals())
describe('plate capture — FR-09 / CON-02', () => {
  it('normalizes spaces, hyphens and case', () => {
    expect(normalizePlate(' 1234 - bCd\t')).toBe('1234BCD')
  })
  // Edmon: ara el format actual és estricte; les antigues o estrangeres van pel mode manual.
  it('blocks formats outside current Spanish plates unless manual mode is chosen', () => {
    expect(isSpanishPlate('1234 BCD')).toBe(true)
    for (const plate of ['123BCD', '12345BCD', '1234ABC', '1234ÑBC', '1234QBC', 'foreign']) {
      expect(isSpanishPlate(plate)).toBe(false)
      expect(validateVehicle({ plate, make: '', model: '' }).ok).toBe(false)
    }
    expect(validateVehicle({ plate: 'M1234AB', make: '', model: '' }, 'manual').ok).toBe(true)
    expect(validateVehicle({ plate: ' - ', make: '', model: '' }).ok).toBe(false)
  })
  it('posts the image field and returns an editable normalized reading', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ plate: '1234-bcd', confidence: 0.65, mock: false })))
    vi.stubGlobal('fetch', fetch)
    const image = new File(['synthetic'], 'plate.jpg', { type: 'image/jpeg' })
    expect(await readPlate(image)).toEqual({ ok: true, result: { plate: '1234BCD', confidence: 0.65, mock: false } })
    expect(fetch.mock.calls[0][0]).toBe('/api/analyze/plate')
    expect(fetch.mock.calls[0][1].body.get('image')).toBe(image)
  })
  it('never offers a simulated reading as the plate', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ plate: '0000BBB', confidence: 0.65, mock: true }))))
    const result = await readPlate(new File(['synthetic'], 'plate.jpg', { type: 'image/jpeg' }))
    expect(result).toEqual({ ok: false, mock: true, message: expect.stringContaining('a mà') })
  })
  it.each(['network', 'http', 'empty', 'invalid'])('offers manual entry on %s failure', async (failure) => {
    vi.stubGlobal('fetch', failure === 'network' ? vi.fn().mockRejectedValue(new Error('offline')) : vi.fn().mockResolvedValue(
      new Response(JSON.stringify(failure === 'empty' ? { plate: null, confidence: 0, mock: true } : {}), { status: failure === 'http' ? 503 : 200 }),
    ))
    const result = await readPlate(new File(['synthetic'], 'plate.jpg'))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toContain('a mà')
  })
})
