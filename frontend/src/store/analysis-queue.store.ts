/**
 * Cua d'anàlisi en segon pla.
 *
 * Cada foto s'envia en fer-la (enqueue*), i el recepcionista pot passar a la roda següent
 * sense esperar: la cua viu fora dels components, així que continua encara que es canviï
 * de pantalla. Quan arriba un resultat, s'escriu directament a useInspectionStore.
 *
 * Regles:
 * - Una sola feina per objectiu (roda + tipus, o el vídeo de danys). Repetir la captura
 *   cancel·la la feina anterior i el resultat endarrerit s'ignora. El darrer resultat bo es
 *   conserva fins que n'arriba un de nou: si el reenviament falla, no es perd.
 *   La UI sap que se n'està calculant un de nou perquè la feina és pending/processing.
 * - Com a màxim MAX_CONCURRENCY peticions alhora; la resta esperen en ordre d'arribada.
 * - Errors transitoris (xarxa, temps límit, 5xx): un reintent automàtic, excepte el vídeo
 *   de danys per evitar tornar a pujar-lo a Gemini. La resta, error directe i retry() manual.
 * - Les fotos i vídeos (File) només són en memòria: aquest store no es persisteix.
 *   S'alliberen en acabar bé, excepte les tres fotos d'un dibuix parcial: es conserven perquè
 *   es pugui substituir només la zona fallida i esborrar-les després de la reanàlisi completa.
 * - Començar o esborrar la inspecció buida la cua.
 *
 * Estat d'una feina: pending (a la cua) → processing (enviant) → done | error.
 */

import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import type { ProcessingStatus } from '../hooks/useProcessing'
import type { WheelId } from '../lib/wheel-positions'
import { analyzeDamages, analyzeSidewall, analyzeTread } from '../services/inspection.service'
import { toApiError, type ApiError } from '../services/http/client'
import { useInspectionStore } from './inspection.store'

// --- Tipus ------------------------------------------------------------------

export type AnalysisTarget =
  | { kind: 'sidewall'; wheel: WheelId }
  | { kind: 'tread'; wheel: WheelId }
  | { kind: 'damages' }

export type JobKey = `${WheelId}:sidewall` | `${WheelId}:tread` | 'damages'

export interface AnalysisJob {
  key: JobKey
  target: AnalysisTarget
  /** Identificador únic de cada enviament; permet descartar respostes endarrerides. */
  token: number
  /** generation de la inspecció quan es va encuar; si canvia, el resultat es descarta. */
  inspectionGeneration: number
  /** Només en memòria. En un dibuix parcial es conserva fins a la reanàlisi completa. */
  files: File[]
  status: ProcessingStatus
  error: ApiError | null
  attempts: number
}

interface QueueState {
  jobs: Partial<Record<JobKey, AnalysisJob>>
  enqueueSidewall: (wheel: WheelId, file: File) => void
  enqueueTread: (wheel: WheelId, files: readonly File[]) => void
  enqueueDamages: (file: File) => void
  /** Torna a encuar una feina en error amb els mateixos fitxers. */
  retry: (key: JobKey) => void
  /** Cancel·la i elimina una feina. */
  cancel: (key: JobKey) => void
  /** Cancel·la i elimina totes les feines. */
  reset: () => void
}

// --- Configuració ------------------------------------------------------------

export const MAX_CONCURRENCY = 2
/** Intents totals per a errors transitoris (1 = sense reintent). */
export const MAX_ATTEMPTS = 2
/** El vídeo de 360° pot pesar desenes de MB. */
export const DAMAGES_TIMEOUT_MS = 360_000

interface SendResult {
  retainFiles: boolean
  /** Aplica la resposta només després de comprovar que aquesta feina encara és la vigent. */
  commit: () => void
}

export function jobKey(target: AnalysisTarget): JobKey {
  return target.kind === 'damages' ? 'damages' : `${target.wheel}:${target.kind}`
}

/** Errors en què té sentit tornar a enviar els mateixos fitxers (xarxa, temps límit, 5xx). */
export function isTransientError(error: ApiError): boolean {
  return (
    error.code === 'NETWORK_ERROR' ||
    error.code === 'TIMEOUT' ||
    (error.status !== null && error.status >= 500)
  )
}

/** Els vídeos són grans i poden activar un servei extern: només es repeteixen per acció humana. */
export function shouldAutoRetry(job: AnalysisJob, error: ApiError): boolean {
  return job.target.kind !== 'damages' && isTransientError(error)
}

// --- Store ------------------------------------------------------------------

const controllers = new Map<number, AbortController>()
let nextToken = 1

export const useAnalysisQueue = create<QueueState>()((set, get) => {
  const patchJob = (key: JobKey, token: number, patch: Partial<AnalysisJob>) =>
    set((state) => {
      const job = state.jobs[key]
      if (!job || job.token !== token) return state
      return { jobs: { ...state.jobs, [key]: { ...job, ...patch } } }
    })

  const isCurrent = (job: AnalysisJob) => get().jobs[job.key]?.token === job.token

  const abortJob = (job: AnalysisJob | undefined) => {
    if (!job) return
    controllers.get(job.token)?.abort()
    controllers.delete(job.token)
  }

  const send = (job: AnalysisJob, signal: AbortSignal): Promise<SendResult> => {
    const { target, files } = job

    switch (target.kind) {
      case 'sidewall':
        return analyzeSidewall(files[0], { signal }).then((response) => ({
          retainFiles: false,
          commit: () => useInspectionStore.getState().setSidewallResult(
            target.wheel,
            { result: response.result, mock: response.mock },
          ),
        }))
      case 'tread':
        return analyzeTread(files, { signal }).then((response) => {
          const partial = response.result.inner_mm === null || response.result.center_mm === null || response.result.outer_mm === null
          return {
            retainFiles: partial,
            commit: () => useInspectionStore.getState().setTreadResult(
              target.wheel,
              { result: response.result, mock: response.mock },
            ),
          }
        })
      case 'damages':
        return analyzeDamages(files[0], { signal, timeoutMs: DAMAGES_TIMEOUT_MS }).then((response) => ({
          retainFiles: false,
          // El report d'aquest endpoint és només de danys; l'informe global es compon al frontend.
          commit: () => useInspectionStore.getState().setDamagesResult({
            result: response.result,
            mock: response.mock,
          }),
        }))
    }
  }

  const start = (job: AnalysisJob) => {
    const controller = new AbortController()
    controllers.set(job.token, controller)
    const attempts = job.attempts + 1
    patchJob(job.key, job.token, { status: 'processing', error: null, attempts })

    send(job, controller.signal)
      .then(({ retainFiles, commit }) => {
        if (!isCurrent(job) || useInspectionStore.getState().generation !== job.inspectionGeneration) return
        commit()
        patchJob(job.key, job.token, { status: 'done', files: retainFiles ? job.files : [] })
      })
      .catch((caught: unknown) => {
        if (!isCurrent(job)) return
        const error = toApiError(caught)
        if (error.code === 'ABORTED') return
        if (shouldAutoRetry(job, error) && attempts < MAX_ATTEMPTS) {
          patchJob(job.key, job.token, { status: 'pending', error })
        } else {
          patchJob(job.key, job.token, { status: 'error', error })
        }
      })
      .finally(() => {
        controllers.delete(job.token)
        pump()
      })
  }

  /** Arrenca feines pendents fins a omplir MAX_CONCURRENCY, per ordre d'arribada. */
  const pump = () => {
    const jobs = Object.values(get().jobs).filter((job): job is AnalysisJob => Boolean(job))
    let running = jobs.filter((job) => job.status === 'processing').length
    const pending = jobs.filter((job) => job.status === 'pending').sort((a, b) => a.token - b.token)
    for (const job of pending) {
      if (running >= MAX_CONCURRENCY) break
      start(job)
      running++
    }
  }

  const enqueue = (target: AnalysisTarget, files: File[]) => {
    const key = jobKey(target)
    abortJob(get().jobs[key])
    // Una captura nova torna a donar prioritat al resultat automàtic només d'aquest bloc.
    // retry() no passa per aquí: repetir el mateix enviament no altera correccions manuals.
    if (target.kind === 'sidewall') {
      useInspectionStore.getState().setSidewallCorrection(target.wheel, null)
    } else if (target.kind === 'tread') {
      useInspectionStore.getState().setTreadCorrection(target.wheel, null)
    }
    const job: AnalysisJob = {
      key,
      target,
      token: nextToken++,
      inspectionGeneration: useInspectionStore.getState().generation,
      files,
      status: 'pending',
      error: null,
      attempts: 0,
    }
    set((state) => ({ jobs: { ...state.jobs, [key]: job } }))
    pump()
  }

  return {
    jobs: {},
    enqueueSidewall: (wheel, file) => enqueue({ kind: 'sidewall', wheel }, [file]),
    enqueueTread: (wheel, files) => enqueue({ kind: 'tread', wheel }, [...files]),
    enqueueDamages: (file) => enqueue({ kind: 'damages' }, [file]),
    retry: (key) => {
      const job = get().jobs[key]
      if (!job || job.status !== 'error') return
      // Un reintent manual és un enviament nou: el token nou permet distingir-ne també
      // la notificació i descartar qualsevol callback endarrerit de l'intent anterior.
      const retried: AnalysisJob = {
        ...job,
        token: nextToken++,
        status: 'pending',
        error: null,
        attempts: 0,
      }
      set((state) => ({ jobs: { ...state.jobs, [key]: retried } }))
      pump()
    },
    cancel: (key) => {
      abortJob(get().jobs[key])
      set((state) => {
        const jobs = { ...state.jobs }
        delete jobs[key]
        return { jobs }
      })
      pump()
    },
    reset: () => {
      Object.values(get().jobs).forEach(abortJob)
      set({ jobs: {} })
    },
  }
})

// Una inspecció nova (o esborrada) buida la cua.
useInspectionStore.subscribe((state, previous) => {
  if (state.generation !== previous.generation) useAnalysisQueue.getState().reset()
})

// --- Hooks de lectura ---------------------------------------------------------

/** Feina d'un objectiu, o undefined si no se n'ha encuat cap. */
export const useAnalysisJob = (target: AnalysisTarget): AnalysisJob | undefined =>
  useAnalysisQueue((state) => state.jobs[jobKey(target)])

export interface QueueSummary {
  pending: number
  processing: number
  error: number
  /** Hi ha feina pendent o en curs: la revisió global encara no és definitiva. */
  busy: boolean
}

export const useAnalysisQueueSummary = (): QueueSummary =>
  useAnalysisQueue(
    useShallow((state) => {
      const jobs = Object.values(state.jobs).filter((job): job is AnalysisJob => Boolean(job))
      const count = (status: ProcessingStatus) => jobs.filter((job) => job.status === status).length
      const pending = count('pending')
      const processing = count('processing')
      return { pending, processing, error: count('error'), busy: pending + processing > 0 }
    }),
  )
