/**
 * Panell de correcció manual d'una roda (FR-09), amb pestanyes Flanc / Dibuix.
 * Es precarrega amb la correcció anterior o, si no n'hi ha, amb el resultat de la IA.
 *
 * La correcció només s'aplica a l'estat del frontend: l'API no té cap endpoint per desar-la (Q-17).
 */

import { useState } from 'react'
import { WHEEL_POSITIONS, type WheelId } from '../../lib/wheel-positions'
import { useInspectionStore } from '../../store/inspection.store'
import { Button } from '../ui/Button'
import { Sheet } from '../ui/Sheet'
import { SidewallCorrectionForm, TreadCorrectionForm } from './ManualCorrectionForm'

export type CorrectionKind = 'flanc' | 'dibuix'

export interface CorrectionSheetProps {
  /** null = tancat. */
  wheel: WheelId | null
  initialKind?: CorrectionKind
  onClose: () => void
}

export function CorrectionSheet({ wheel, initialKind = 'flanc', onClose }: CorrectionSheetProps) {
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
      {wheel && <CorrectionBody key={`${wheel}-${initialKind}`} wheel={wheel} initialKind={initialKind} onDone={onClose} />}
    </Sheet>
  )
}

function CorrectionBody({ wheel, initialKind, onDone }: { wheel: WheelId; initialKind: CorrectionKind; onDone: () => void }) {
  const [kind, setKind] = useState<CorrectionKind>(initialKind)
  const state = useInspectionStore((store) => store.wheels[wheel])
  const setSidewallCorrection = useInspectionStore((store) => store.setSidewallCorrection)
  const setTreadCorrection = useInspectionStore((store) => store.setTreadCorrection)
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
        <SidewallCorrectionForm
          initialValue={state.sidewallCorrection ?? state.sidewall?.result ?? null}
          onSubmit={(correction) => {
            setSidewallCorrection(wheel, correction)
            onDone()
          }}
          onCancel={onDone}
        />
      ) : (
        <TreadCorrectionForm
          initialValue={state.treadCorrection ?? state.tread?.result ?? null}
          onSubmit={(correction) => {
            setTreadCorrection(wheel, correction)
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
