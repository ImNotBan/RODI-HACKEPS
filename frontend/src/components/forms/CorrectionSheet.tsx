/**
 * Panell de correcció manual d'una roda (FR-09), amb pestanyes Flanc / Dibuix.
 * Es precarrega amb la correcció anterior o, si no n'hi ha, amb el resultat de la IA.
 *
 * La correcció només s'aplica a l'estat del frontend: l'API no té cap endpoint per desar-la (Q-17).
 * El flanc, però, es valida abans al servidor (POST /api/analyze/sidewall/manual), que en comprova
 * els camps i calcula load_kg i speed_kmh:
 * - si el servidor demana revisar camps, es marquen al formulari i es pot aplicar igualment;
 * - si la ruta no existeix (backend sense aquesta versió) o no hi ha connexió, s'aplica
 *   amb la validació local, com abans.
 */

import { useState } from 'react'
import { WHEEL_POSITIONS, type WheelId } from '../../lib/wheel-positions'
import type { SidewallCorrectionRequiredDetail } from '../../services/api-types'
import { toApiError, type ApiError } from '../../services/http/client'
import { correctionRequiredDetail, submitSidewallManual } from '../../services/inspection.service'
import { useAnalysisQueue } from '../../store/analysis-queue.store'
import { useInspectionStore, type SidewallCorrection } from '../../store/inspection.store'
import { Button } from '../ui/Button'
import { Sheet } from '../ui/Sheet'
import { toast } from '../ui/Toast'
import { SidewallCorrectionForm, TreadCorrectionForm } from './ManualCorrectionForm'
import { correctionFromResult, fromReadableValues, serverFieldErrors, toManualValues } from './validation'

export type CorrectionKind = 'flanc' | 'dibuix'

export interface CorrectionSheetProps {
  /** null = tancat. */
  wheel: WheelId | null
  initialKind?: CorrectionKind
  /** El servidor no ha pogut llegir tot el flanc: valors llegits i camps a revisar. */
  sidewallReview?: SidewallCorrectionRequiredDetail | null
  onClose: () => void
}

/** Errors en què el servidor no ha pogut validar (no hi és o no respon): es valida en local. */
function serverUnavailable(error: ApiError): boolean {
  return (
    error.code === 'NETWORK_ERROR' ||
    error.code === 'TIMEOUT' ||
    error.status === 404 ||
    error.status === 405 ||
    (error.status !== null && error.status >= 500)
  )
}

export function CorrectionSheet({ wheel, initialKind = 'flanc', sidewallReview = null, onClose }: CorrectionSheetProps) {
  return (
    <Sheet
      open={wheel !== null}
      onClose={onClose}
      title={
        wheel ? (
          <>
            <span className="mr-2 font-mono text-base text-muted">{wheel}</span>
            Introduir a mà
          </>
        ) : (
          '—'
        )
      }
    >
      {/* key: en canviar de roda o de pestanya inicial, els formularis es tornen a precarregar */}
      {wheel && (
        <CorrectionBody
          key={`${wheel}-${initialKind}`}
          wheel={wheel}
          initialKind={initialKind}
          sidewallReview={sidewallReview}
          onDone={onClose}
        />
      )}
    </Sheet>
  )
}

interface CorrectionBodyProps {
  wheel: WheelId
  initialKind: CorrectionKind
  sidewallReview: SidewallCorrectionRequiredDetail | null
  onDone: () => void
}

function CorrectionBody({ wheel, initialKind, sidewallReview, onDone }: CorrectionBodyProps) {
  const [kind, setKind] = useState<CorrectionKind>(initialKind)
  /** Correcció que el servidor ha rebutjat; es pot aplicar igualment (FR-09: poder continuar). */
  const [unvalidated, setUnvalidated] = useState<SidewallCorrection | null>(null)
  const state = useInspectionStore((store) => store.wheels[wheel])
  const setSidewallCorrection = useInspectionStore((store) => store.setSidewallCorrection)
  const setTreadCorrection = useInspectionStore((store) => store.setTreadCorrection)
  const cancelAnalysis = useAnalysisQueue((store) => store.cancel)
  const hasCorrection = kind === 'flanc' ? state.sidewallCorrection !== null : state.treadCorrection !== null
  const hasAi = kind === 'flanc' ? state.sidewall !== null : state.tread !== null

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-2">
        {WHEEL_POSITIONS[wheel].label}. Els valors corregits es marquen com a introduïts a mà a l'informe.
      </p>

      <div role="tablist" aria-label="Dades a corregir" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg-2 p-1">
        {(['flanc', 'dibuix'] as const).map((id) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={kind === id}
            onClick={() => setKind(id)}
            className={`min-h-10 rounded-lg text-sm font-semibold transition ${
              kind === id ? 'bg-surface-3 text-fg' : 'text-muted hover:text-fg-2'
            }`}
          >
            {id === 'flanc' ? 'Flanc' : 'Dibuix'}
          </button>
        ))}
      </div>

      {kind === 'flanc' ? (
        <>
          {sidewallReview && (
            <p role="status" className="text-sm text-fg-2">
              No s'ha pogut llegir tot el flanc. Revisa els camps marcats: la resta ja està omplerta.
            </p>
          )}
          <SidewallCorrectionForm
            initialValue={state.sidewallCorrection ?? state.sidewall?.result ?? null}
            prefill={sidewallReview ? fromReadableValues(sidewallReview.readable_values) : undefined}
            initialErrors={sidewallReview ? serverFieldErrors(sidewallReview.fields) : undefined}
            onSubmit={async (correction) => {
              setUnvalidated(null)
              try {
                const response = await submitSidewallManual({ values: toManualValues(correction) })
                setSidewallCorrection(wheel, correctionFromResult(response.result))
                cancelAnalysis(`${wheel}:sidewall`)
                toast('Valor corregit') // Edmon: avís d'interfície
                onDone()
                return
              } catch (caught) {
                const review = correctionRequiredDetail(caught)
                if (review) {
                  setUnvalidated(correction)
                  return serverFieldErrors(review.fields)
                }
                if (serverUnavailable(toApiError(caught))) {
                  setSidewallCorrection(wheel, correction)
                  cancelAnalysis(`${wheel}:sidewall`)
                  toast('Valor corregit') // Edmon: avís d'interfície
                  onDone()
                  return
                }
                setUnvalidated(correction)
              }
            }}
            onCancel={onDone}
          />
          {unvalidated && (
            <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
              <p className="text-sm text-fg-2">
                El servidor no ha validat aquesta correcció. Pots revisar els camps marcats o aplicar-la igualment.
              </p>
              <Button
                variant="ghost"
                onClick={() => {
                  setSidewallCorrection(wheel, unvalidated)
                  cancelAnalysis(`${wheel}:sidewall`)
                  toast('Valor corregit') // Edmon: avís d'interfície
                  onDone()
                }}
              >
                Aplicar sense validar
              </Button>
            </div>
          )}
        </>
      ) : (
        <TreadCorrectionForm
          initialValue={state.treadCorrection ?? state.tread?.result ?? null}
          onSubmit={(correction) => {
            setTreadCorrection(wheel, correction)
            cancelAnalysis(`${wheel}:tread`)
            toast('Valor corregit') // Edmon: avís d'interfície
            onDone()
          }}
          onCancel={onDone}
        />
      )}

      {hasCorrection && (
        <Button
          variant="ghost"
          onClick={() => {
            if (kind === 'flanc') setSidewallCorrection(wheel, null)
            else setTreadCorrection(wheel, null)
            onDone()
          }}
        >
          {hasAi ? 'Descartar la correcció i tornar al valor de la IA' : 'Esborrar la correcció'}
        </Button>
      )}
    </div>
  )
}
