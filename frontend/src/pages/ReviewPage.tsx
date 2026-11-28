import { Check, FileText, Pencil } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { StatusBadge } from '../components/ui/StatusBadge'
import { STATUS_LABEL, type VisualStatus } from '../components/ui/status'
import { VehicleViewer } from '../components/vehicle/VehicleViewer'
import { TireDetailPanel } from '../components/results/TireDetailPanel'
import { DamageDetailPanel } from '../components/results/DamageDetailPanel'
import { WHEEL_POSITIONS, type WheelId } from '../lib/wheel-positions'
import { CAPTURE_ORDER } from '../components/vehicle/capture-order'
import { PREVIEW_MARKERS, SEMAPHORE_SHOWCASE, SIDEWALL_LABELS, zonesWith } from './visual-preview'

const SEMAPHORE: VisualStatus[] = ['correcte', 'planificar', 'canviar', 'critic']

/**
 * 6 · Revisió global. Resum visual: cotxe amb el color de cada roda i comptadors.
 * TODO(Laia): resum des de selectors.ts i bloquejar «Generar informe» si falta alguna cosa.
 */
export function ReviewPage() {
  const navigate = useNavigate()
  const [wheel, setWheel] = useState<WheelId | null>(null)
  const [damage, setDamage] = useState<string | null>(null)
  // Estat visual de mostra: un color per roda per revisar el semàfor. NO són resultats.
  const wheels = SEMAPHORE_SHOWCASE
  const damages = PREVIEW_MARKERS
  const currentDamage = damages.find((d) => d.id === damage) ?? null

  return (
    <AppShell
      route="review"
      primary={
        <Button variant="primary" size="lg" icon={<FileText className="size-5" aria-hidden />} onClick={() => navigate(ROUTES.report)}>
          Generar informe
        </Button>
      }
    >
      <div className="mx-auto grid w-full max-w-5xl gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
        <div className="h-[320px] rounded-2xl border border-line bg-bg-2 p-3 sm:h-[400px] lg:h-[540px]">
          <VehicleViewer
            wheels={wheels}
            damages={damages}
            selectedWheel={wheel}
            selectedDamage={damage}
            onSelectWheel={(id) => {
              setDamage(null)
              setWheel(id)
            }}
            onSelectDamage={(id) => {
              setWheel(null)
              setDamage(id)
            }}
          />
        </div>

        <div className="flex flex-col gap-3">
          <Card heading="Pneumàtics">
            <dl className="grid grid-cols-2 gap-2">
              {SEMAPHORE.map((s) => (
                <div key={s} className="flex items-center justify-between gap-2 rounded-lg bg-bg-2 px-2.5 py-2">
                  <dt>
                    <StatusBadge status={s} size="sm" />
                  </dt>
                  <dd className="font-display text-xl font-semibold" aria-label={`${STATUS_LABEL[s]}: —`}>
                    —
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card heading="Danys">
            <p className="font-display text-3xl font-semibold">—</p>
            <p className="text-xs text-muted">Detectats i afegits a mà</p>
          </Card>

          <ul className="flex flex-col gap-2" aria-label="Rodes">
            {CAPTURE_ORDER.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setWheel(id)}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 text-left hover:bg-surface-2"
                >
                  <span className="w-7 font-mono text-sm font-bold">{id}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{WHEEL_POSITIONS[id].label}</span>
                  <StatusBadge status={wheels[id]} size="sm" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <TireDetailPanel
        open={wheel !== null}
        onClose={() => setWheel(null)}
        wheel={wheel}
        status={wheel ? wheels[wheel] : 'pendent'}
        zones={zonesWith(wheel ? wheels[wheel] : 'pendent')}
        sidewall={SIDEWALL_LABELS}
        actions={
          <div className="flex gap-2 [&>*]:flex-1">
            <Button variant="secondary" icon={<Pencil className="size-4" aria-hidden />} pending>
              Introduir a mà
            </Button>
            <Button variant="primary" icon={<Check className="size-4" aria-hidden />} pending>
              Confirmar
            </Button>
          </div>
        }
      />
      <DamageDetailPanel
        open={currentDamage !== null}
        onClose={() => setDamage(null)}
        number={currentDamage?.number ?? null}
      />
    </AppShell>
  )
}
