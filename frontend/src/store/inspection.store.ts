/**
 * Estat de la inspecció en curs: vehicle, progrés de les 4 rodes, resultats i correccions manuals.
 *
 * Persistència:
 * - Només dades serialitzables. Les fotos i vídeos (File, Blob, object URL) no entren mai a l'store;
 *   viuen a l'estat local dels hooks de captura.
 * - Els JPEG base64 d'evidència només viuen en memòria i s'exclouen de sessionStorage.
 * - S'usa sessionStorage: la inspecció sobreviu a un refresc, però s'esborra en tancar la pestanya.
 *   La matrícula és una dada privada (AGENTS.md), i així no queda guardada al dispositiu.
 */

import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type {
  DamageResult,
  InspectionResult,
  SidewallResult,
  TreadResult,
  VehicleResult,
} from '../services/api-types'
import { WHEEL_IDS, wheelIdFromApiPosition, type WheelId } from '../lib/wheel-positions'
import { normalizePlate } from '../lib/plate'

// --- Tipus ------------------------------------------------------------------

/** Dades del vehicle que recull VehicleIdForm (subconjunt de VehicleResult del contracte). */
export type VehicleDraft = Pick<VehicleResult, 'plate' | 'make' | 'model'> & {
  /** Edmon: quilòmetres del comptador (VehicleResult.mileage_km), opcionals; l'informe ja els mostra. */
  mileage_km?: VehicleResult['mileage_km']
}

/** Resultat rebut de l'API, amb la seva marca mock per no presentar-lo mai com a real. */
export interface AnalysisRecord<T> {
  result: T
  mock: boolean
}

/**
 * Correcció manual del flanc (FR-09). Mateixos camps que SidewallResult, sense confidence.
 * null = camp desconegut. Quins camps són obligatoris està pendent (Q-07);
 * la validació provisional és a components/forms/validation.ts.
 */
export type SidewallCorrection = {
  [K in Exclude<keyof SidewallResult, 'confidence'>]: SidewallResult[K] | null
}

/**
 * Correcció manual de la profunditat (FR-09): les tres zones mesurades.
 * minimum_mm i status no es guarden: el mínim es deriva, i la classificació a 4,0 mm està pendent (Q-06).
 */
export type TreadCorrection = { [K in 'inner_mm' | 'center_mm' | 'outer_mm']: number }

export interface WheelState {
  sidewall: AnalysisRecord<SidewallResult> | null
  tread: AnalysisRecord<TreadResult> | null
  sidewallCorrection: SidewallCorrection | null
  treadCorrection: TreadCorrection | null
}

export type DamageReview = 'confirmed' | 'discarded'

export type StepProgress = 'missing' | 'analyzed' | 'corrected'

export interface WheelProgress {
  sidewall: StepProgress
  tread: StepProgress
  complete: boolean
}

export interface InspectionData {
  /** ISO 8601, moment en què s'ha començat la inspecció al dispositiu. null = cap inspecció activa. */
  startedAt: string | null
  vehicle: VehicleDraft | null
  wheels: Record<WheelId, WheelState>
  damages: AnalysisRecord<DamageResult[]> | null
  /** Revisió humana de cada dany detectat, per DamageResult.id. Sense entrada = pendent de revisar. */
  damageReview: Record<string, DamageReview>
}

interface InspectionActions {
  /** Comença una inspecció nova i descarta l'anterior. */
  startInspection: () => void
  setVehicle: (vehicle: VehicleDraft) => void
  /** null esborra el resultat anterior (p. ex. en repetir la foto, mentre arriba el nou). */
  setSidewallResult: (wheel: WheelId, record: AnalysisRecord<SidewallResult> | null) => void
  setTreadResult: (wheel: WheelId, record: AnalysisRecord<TreadResult> | null) => void
  /** null elimina la correcció i torna a valer el resultat de l'API. */
  setSidewallCorrection: (wheel: WheelId, correction: SidewallCorrection | null) => void
  setTreadCorrection: (wheel: WheelId, correction: TreadCorrection | null) => void
  /** Esborra resultat i correccions d'una roda (repetir la captura). */
  resetWheel: (wheel: WheelId) => void
  /** Un resultat nou de danys també esborra la revisió anterior (els id poden canviar). */
  setDamagesResult: (record: AnalysisRecord<DamageResult[]> | null) => void
  /** null torna el dany a «pendent de revisar». */
  setDamageReview: (damageId: string, review: DamageReview | null) => void
  /** Esborra totes les dades, també de l'emmagatzematge de la sessió. */
  reset: () => void
  /**
   * Mode demo (Edmon): comença una inspecció nova amb la resposta de GET /api/mock/inspection
   * (tal com arriba, amb mock: true) per recórrer totes les pantalles sense fotos ni formularis.
   * Laia: és l'únic canvi a l'store; no toca la cua d'anàlisi.
   */
  loadDemoInspection: (demo: InspectionResult) => void
  /**
   * Demo guiada: completa només la roda indicada amb el resultat sintètic corresponent.
   * La persona que crida aquesta acció també ha d'anul·lar qualsevol anàlisi en curs de la roda.
   */
  loadDemoWheel: (wheel: WheelId, demo: InspectionResult) => void
}

interface InspectionRuntime {
  /**
   * Augmenta a cada startInspection() o reset(). No es persisteix.
   * Permet a la cua d'anàlisi descartar resultats d'una inspecció anterior
   * (dues inspeccions poden començar en el mateix mil·lisegon, així que startedAt no serveix).
   */
  generation: number
}

export type InspectionState = InspectionData & InspectionRuntime & InspectionActions

// --- Estat inicial ----------------------------------------------------------

const emptyWheel = (): WheelState => ({
  sidewall: null,
  tread: null,
  sidewallCorrection: null,
  treadCorrection: null,
})

const emptyWheels = (): Record<WheelId, WheelState> =>
  Object.fromEntries(WHEEL_IDS.map((id) => [id, emptyWheel()])) as Record<WheelId, WheelState>

const initialData = (): InspectionData => ({
  startedAt: null,
  vehicle: null,
  wheels: emptyWheels(),
  damages: null,
  damageReview: {},
})

/**
 * Còpia segura per a sessionStorage. L'evidència continua disponible a l'estat en memòria,
 * però un refresc no conserva cap fotograma privat ni el seu indicador.
 */
export function toPersistedInspectionData(data: InspectionData): InspectionData {
  const damages = data.damages
    ? {
        ...data.damages,
        result: data.damages.result.map((damage) => ({
          ...damage,
          evidence_available: false,
          evidence: null,
        })),
      }
    : null
  return { ...data, damages }
}

// --- Store ------------------------------------------------------------------

export const useInspectionStore = create<InspectionState>()(
  persist(
    (set) => {
      const updateWheel = (wheel: WheelId, patch: Partial<WheelState>) =>
        set((state) => ({
          wheels: { ...state.wheels, [wheel]: { ...state.wheels[wheel], ...patch } },
        }))

      return {
        ...initialData(),
        generation: 0,

        startInspection: () =>
          set((state) => ({
            ...initialData(),
            startedAt: new Date().toISOString(),
            generation: state.generation + 1,
          })),
        setVehicle: (vehicle) => set({ vehicle }),
        setSidewallResult: (wheel, record) => updateWheel(wheel, { sidewall: record }),
        setTreadResult: (wheel, record) => updateWheel(wheel, { tread: record }),
        setSidewallCorrection: (wheel, correction) =>
          updateWheel(wheel, { sidewallCorrection: correction }),
        setTreadCorrection: (wheel, correction) => updateWheel(wheel, { treadCorrection: correction }),
        resetWheel: (wheel) => updateWheel(wheel, emptyWheel()),
        setDamagesResult: (record) => set({ damages: record, damageReview: {} }),
        setDamageReview: (damageId, review) =>
          set((state) => {
            const damageReview = { ...state.damageReview }
            if (review) damageReview[damageId] = review
            else delete damageReview[damageId]
            return { damageReview }
          }),
        // Mode demo (Edmon): vegeu loadDemoInspection a InspectionActions.
        loadDemoInspection: (demo) =>
          set((state) => {
            const wheels = emptyWheels()
            for (const tire of demo.tires) {
              const id = wheelIdFromApiPosition(tire.position)
              wheels[id] = {
                ...wheels[id],
                sidewall: { result: tire.sidewall, mock: demo.mock },
                tread: { result: tire.tread, mock: demo.mock },
              }
            }
            return {
              ...initialData(),
              startedAt: new Date().toISOString(),
              generation: state.generation + 1,
              // Edmon: també els km de la resposta simulada, perquè l'informe de la demo no surti amb «—».
              // La matrícula es desa sense espais, com la del formulari («4827KLM»); EuPlate la formata.
              vehicle: { plate: normalizePlate(demo.vehicle.plate), make: demo.vehicle.make, model: demo.vehicle.model, mileage_km: demo.vehicle.mileage_km },
              wheels,
              damages: { result: demo.damages, mock: demo.mock },
            }
          }),
        loadDemoWheel: (wheel, demo) => {
          if (demo.mock !== true) throw new Error('Expected synthetic demo data.')
          const tire = demo.tires.find((candidate) => wheelIdFromApiPosition(candidate.position) === wheel)
          if (!tire) throw new Error(`Missing demo data for wheel ${wheel}.`)
          updateWheel(wheel, {
            sidewall: { result: tire.sidewall, mock: true },
            tread: { result: tire.tread, mock: true },
            sidewallCorrection: null,
            treadCorrection: null,
          })
        },
        reset: () => {
          set((state) => ({ ...initialData(), generation: state.generation + 1 }))
          useInspectionStore.persist.clearStorage()
        },
      }
    },
    {
      name: 'rodi-inspection',
      version: 2,
      storage: createJSONStorage(() => sessionStorage),
      // La versió 2 elimina també evidències que hagués pogut desar la versió anterior.
      migrate: (persistedState) =>
        toPersistedInspectionData({
          ...initialData(),
          ...(persistedState as Partial<InspectionData>),
        }),
      // Només dades; les accions no es persisteixen.
      partialize: ({ startedAt, vehicle, wheels, damages, damageReview }): InspectionData =>
        toPersistedInspectionData({ startedAt, vehicle, wheels, damages, damageReview }),
    },
  ),
)

// --- Derivats (funcions pures, reutilitzables des de selectors) ---------------

function stepProgress(analyzed: unknown, corrected: unknown): StepProgress {
  if (corrected) return 'corrected'
  if (analyzed) return 'analyzed'
  return 'missing'
}

function hasCompleteTread(record: AnalysisRecord<TreadResult> | null): boolean {
  if (!record) return false
  const { inner_mm, center_mm, outer_mm } = record.result
  return inner_mm !== null && center_mm !== null && outer_mm !== null
}

export function getWheelProgress(wheel: WheelState): WheelProgress {
  const sidewall = stepProgress(wheel.sidewall, wheel.sidewallCorrection)
  // Un 200 parcial amb una zona null encara necessita foto o correcció i no completa la roda.
  const tread = stepProgress(hasCompleteTread(wheel.tread), wheel.treadCorrection)
  return { sidewall, tread, complete: sidewall !== 'missing' && tread !== 'missing' }
}

export function countCompletedWheels(wheels: Record<WheelId, WheelState>): number {
  return WHEEL_IDS.filter((id) => getWheelProgress(wheels[id]).complete).length
}

/** Hook de conveniència: progrés d'una roda. */
export const useWheelProgress = (wheel: WheelId): WheelProgress =>
  getWheelProgress(useInspectionStore((state) => state.wheels[wheel]))

/** Hook de conveniència: quantes rodes de les 4 estan completes. */
export const useCompletedWheelCount = (): number =>
  useInspectionStore((state) => countCompletedWheels(state.wheels))
