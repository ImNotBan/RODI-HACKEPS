import { describe, expect, it } from 'vitest'
import type { WheelId } from '../lib/wheel-positions'
import type { AnalysisJob } from './analysis-queue.store'
import { correctedAnalysisErrors, type WheelView } from './selectors'

type View = Pick<WheelView, 'tire' | 'sidewallJob' | 'treadJob'>

const job = (status: AnalysisJob['status']) => ({ status }) as AnalysisJob
const view = (sidewall: string, tread: string, sidewallJob?: AnalysisJob, treadJob?: AnalysisJob): View =>
  ({ tire: { sidewall: { source: sidewall }, tread: { source: tread } }, sidewallJob, treadJob }) as unknown as View

describe('correctedAnalysisErrors', () => {
  it('compta només els errors de rodes ja corregides a mà (FR-09)', () => {
    const views: Record<WheelId, View> = {
      DE: view('auto', 'manual', job('done'), job('error')), // dibuix corregit
      DD: view('missing', 'mixed', job('error'), job('error')), // flanc pendent, dibuix corregit
      PE: view('missing', 'missing', undefined, job('error')), // error sense corregir
      PD: view('manual', 'auto', job('error'), job('done')), // flanc corregit
    }
    expect(correctedAnalysisErrors(views)).toBe(3)
  })
})
