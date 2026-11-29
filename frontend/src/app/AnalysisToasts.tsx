import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { toast, useToast } from '../components/ui/Toast'
import { partialTreadNotice, wheelAnalysisTitle, wheelErrorNotice } from '../lib/wheel-analysis-notification'
import { WHEEL_IDS } from '../lib/wheel-positions'
import { isTransientError, useAnalysisQueue, type JobKey } from '../store/analysis-queue.store'
import { getWheelProgress, useInspectionStore } from '../store/inspection.store'

const toastId = (key: JobKey) => `wheel-analysis:${key}`
const WHEEL_JOB_KEYS: JobKey[] = WHEEL_IDS.flatMap((wheel) => [
  `${wheel}:sidewall` as JobKey,
  `${wheel}:tread` as JobKey,
])

/** Un error de roda té prioritat sobre avisos efímers com «Foto guardada». */
function dismissTransientToasts() {
  const state = useToast.getState()
  state.items
    .filter((item) => item.durationMs !== null)
    .forEach((item) => state.dismiss(item.id))
}

/**
 * Observa totes les anàlisis de rodes, encara que la persona ja sigui en una altra pantalla.
 * Anuncia una sola vegada cada error o resultat parcial i manté l'acció vinculada a la roda.
 */
export function AnalysisToasts() {
  const navigate = useNavigate()
  const jobs = useAnalysisQueue((state) => state.jobs)
  const wheels = useInspectionStore((state) => state.wheels)
  const generation = useInspectionStore((state) => state.generation)
  const seen = useRef(new Set<string>())
  const problemKeys = useRef(new Set<JobKey>())
  const previousGeneration = useRef(generation)

  useEffect(() => {
    if (generation === previousGeneration.current) return
    previousGeneration.current = generation
    seen.current.clear()
    problemKeys.current.clear()
    for (const key of WHEEL_JOB_KEYS) useToast.getState().dismiss(toastId(key))
  }, [generation])

  useEffect(() => {
    const announcePartial = (
      key: JobKey,
      event: string,
      notice: NonNullable<ReturnType<typeof partialTreadNotice>>,
    ) => {
      if (seen.current.has(event)) return
      seen.current.add(event)
      problemKeys.current.add(key)
      dismissTransientToasts()
      toast(notice.message, {
        id: toastId(key),
        title: notice.title,
        tone: 'warning',
        durationMs: null,
        action: {
          label: notice.actionLabel,
          onClick: () => notice.href && navigate(notice.href, { state: { focusAnalysisProblem: true } }),
        },
      })
    }

    for (const wheel of WHEEL_IDS) {
      const progress = getWheelProgress(wheels[wheel])
      const resolvedWithoutJob: [JobKey, boolean][] = [
        [`${wheel}:sidewall` as JobKey, progress.sidewall !== 'missing'],
        [`${wheel}:tread` as JobKey, progress.tread !== 'missing'],
      ]
      for (const [key, resolved] of resolvedWithoutJob) {
        if (!jobs[key] && resolved) {
          useToast.getState().dismiss(toastId(key))
          problemKeys.current.delete(key)
        }
      }
      if (wheels[wheel].sidewallCorrection !== null) {
        const key = `${wheel}:sidewall` as JobKey
        useToast.getState().dismiss(toastId(key))
        problemKeys.current.delete(key)
      }
      if (wheels[wheel].treadCorrection !== null) {
        const key = `${wheel}:tread` as JobKey
        useToast.getState().dismiss(toastId(key))
        problemKeys.current.delete(key)
      }
    }

    // La cua no es persisteix, però un resultat parcial sí: després d'un refresh també s'avisa.
    for (const wheel of WHEEL_IDS) {
      const key = `${wheel}:tread` as JobKey
      if (jobs[key] || wheels[wheel].treadCorrection !== null) continue
      const notice = partialTreadNotice(wheel, wheels[wheel].tread?.result)
      if (!notice) continue
      announcePartial(key, `persisted:${wheel}:${notice.zones.join(',')}`, notice)
    }

    for (const job of Object.values(jobs)) {
      if (!job || job.target.kind === 'damages') continue
      const key = job.key
      const wheelState = wheels[job.target.wheel]
      const manuallyResolved = job.target.kind === 'sidewall'
        ? wheelState.sidewallCorrection !== null
        : wheelState.treadCorrection !== null

      if (manuallyResolved) {
        useToast.getState().dismiss(toastId(key))
        problemKeys.current.delete(key)
        continue
      }

      if (job.status === 'pending' || job.status === 'processing') {
        if (problemKeys.current.has(key)) useToast.getState().dismiss(toastId(key))
        continue
      }

      const errorNotice = wheelErrorNotice(job, Boolean(job.error && isTransientError(job.error)))
      if (errorNotice) {
        const event = `${job.token}:error:${job.error?.code ?? 'unknown'}`
        if (seen.current.has(event)) continue
        seen.current.add(event)
        problemKeys.current.add(key)
        dismissTransientToasts()
        toast(errorNotice.message, {
          id: toastId(key),
          title: errorNotice.title,
          tone: 'error',
          durationMs: null,
          action: {
            label: errorNotice.actionLabel,
            onClick: () => {
              if (errorNotice.action === 'retry') useAnalysisQueue.getState().retry(key)
              else if (errorNotice.href) navigate(errorNotice.href, { state: { focusAnalysisProblem: true } })
            },
          },
        })
        continue
      }

      const partialNotice = job.status === 'done' && job.target.kind === 'tread'
        ? partialTreadNotice(job.target.wheel, wheelState.tread?.result)
        : null
      if (partialNotice) {
        const event = `${job.token}:partial:${partialNotice.zones.join(',')}`
        announcePartial(key, event, partialNotice)
        continue
      }

      if (job.status === 'done' && problemKeys.current.has(key)) {
        const event = `${job.token}:recovered`
        if (!seen.current.has(event)) {
          seen.current.add(event)
          toast(
            job.target.kind === 'sidewall'
              ? "La reanàlisi del flanc s'ha completat."
              : "La reanàlisi del dibuix s'ha completat.",
            {
              id: toastId(key),
              title: wheelAnalysisTitle(job.target.wheel),
              tone: 'success',
              durationMs: 3_500,
            },
          )
        }
        problemKeys.current.delete(key)
      }
    }
  }, [jobs, navigate, wheels])

  return null
}
