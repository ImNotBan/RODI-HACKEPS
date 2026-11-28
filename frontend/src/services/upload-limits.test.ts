import { describe, expect, it } from 'vitest'
import { DAMAGE_VIDEO_MAX_BYTES, IMAGE_MAX_BYTES, uploadSizeError } from './upload-limits'

const blobOf = (size: number) => ({ size }) as Blob

describe('uploadSizeError', () => {
  it('deixa passar fitxers fins al límit exacte del backend', () => {
    expect(uploadSizeError(blobOf(IMAGE_MAX_BYTES), IMAGE_MAX_BYTES, 'foto')).toBeNull()
    expect(uploadSizeError(blobOf(DAMAGE_VIDEO_MAX_BYTES), DAMAGE_VIDEO_MAX_BYTES, 'vídeo')).toBeNull()
  })

  it('explica la mida i el màxim quan el supera', () => {
    expect(uploadSizeError(blobOf(IMAGE_MAX_BYTES + 1), IMAGE_MAX_BYTES, 'foto')).toMatch(/^La foto fa 15,1 MB i el màxim és 15 MB\./)
    expect(uploadSizeError(blobOf(312_400_000), DAMAGE_VIDEO_MAX_BYTES, 'vídeo')).toMatch(/^El vídeo fa 312,4 MB i el màxim és 250 MB\./)
  })
})
