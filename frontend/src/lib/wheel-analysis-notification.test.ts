import { describe, expect, it } from 'vitest'
import { ApiError } from '../services/http/client'
import type { TreadResult } from '../services/api-types'
import type { AnalysisJob } from '../store/analysis-queue.store'
import { partialTreadNotice, wheelCaptureHref, wheelErrorNotice } from './wheel-analysis-notification'

const treadErrorJob = (error: ApiError): AnalysisJob => ({
  key: 'PD:tread',
  target: { kind: 'tread', wheel: 'PD' },
  token: 1,
  inspectionGeneration: 1,
  files: [],
  status: 'error',
  error,
  attempts: 1,
})

describe('avisos d’anàlisi per roda', () => {
  it('identifica la roda i les zones d’un error total i obre la primera zona', () => {
    const error = new ApiError(
      'TREAD_ANALYSIS_FAILED',
      'inner: bad; outer: bad',
      422,
      { zones: { outer: 'No readable coin ring detected.', inner: 'No one-euro coin circle detected.' } },
    )

    expect(wheelErrorNotice(treadErrorJob(error), false)).toEqual(expect.objectContaining({
      title: 'Roda PD · Posterior dreta',
      message: "No s'han pogut llegir les zones interior i exterior del dibuix.",
      zones: ['inner', 'outer'],
      action: 'review',
      actionLabel: 'Repetir les fotos',
      href: '/escaneig?roda=PD&tipus=dibuix&zona=inner',
    }))
  })

  it('enfoca la zona exacta quan la foto és massa gran', () => {
    const error = new ApiError(
      'TREAD_IMAGE_TOO_LARGE',
      'outer: Upload a tread photo no larger than 15 MB.',
      413,
    )

    expect(wheelErrorNotice(treadErrorJob(error), false)).toEqual(expect.objectContaining({
      zones: ['outer'],
      actionLabel: 'Repetir la foto',
      href: '/escaneig?roda=PD&tipus=dibuix&zona=outer',
    }))
  })

  it('ofereix reintent directe per un error transitori del flanc', () => {
    const job: AnalysisJob = {
      ...treadErrorJob(new ApiError('TIMEOUT', 'slow', null)),
      key: 'DE:sidewall',
      target: { kind: 'sidewall', wheel: 'DE' },
    }

    expect(wheelErrorNotice(job, true)).toEqual(expect.objectContaining({
      title: 'Roda DE · Davantera esquerra',
      message: "No s'ha pogut completar l'anàlisi del flanc.",
      action: 'retry',
      actionLabel: 'Tornar a analitzar',
      href: undefined,
    }))
  })

  it('tracta un 200 amb failed_zones com un problema accionable', () => {
    const partial: TreadResult = {
      inner_mm: 4.7,
      center_mm: null,
      outer_mm: 4.6,
      minimum_mm: 4.6,
      status: 'ok',
      confidence: 0.8,
      failed_zones: { center: 'No readable coin ring detected.' },
    }

    expect(partialTreadNotice('DD', partial)).toEqual(expect.objectContaining({
      title: 'Roda DD · Davantera dreta',
      message: "No s'ha pogut llegir la zona central del dibuix.",
      zones: ['center'],
      actionLabel: 'Repetir la foto',
      href: '/escaneig?roda=DD&tipus=dibuix&zona=center',
    }))
  })

  it('no avisa quan failed_zones ja té un valor mesurat', () => {
    const complete: TreadResult = {
      inner_mm: 4.7,
      center_mm: 4.8,
      outer_mm: 4.6,
      minimum_mm: 4.6,
      status: 'ok',
      confidence: 0.9,
      failed_zones: { center: 'stale reason' },
    }
    expect(partialTreadNotice('DE', complete)).toBeNull()
  })

  it('genera una URL enfocada al bloc encara que no hi hagi zona', () => {
    expect(wheelCaptureHref('PE', 'sidewall')).toBe('/escaneig?roda=PE&tipus=flanc')
  })
})
