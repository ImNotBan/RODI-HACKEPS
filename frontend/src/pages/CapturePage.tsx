import { ArrowRight, Camera, ImageUp } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { StatusBadge } from '../components/ui/StatusBadge'
import { CaptureGuide, type CaptureMode } from '../components/capture/CaptureGuide'
import { TreadZones } from '../components/results/TreadZones'
import { WHEEL_IDS, WHEEL_POSITIONS, type WheelId } from '../lib/wheel-positions'
import { CAPTURE_ORDER } from '../components/vehicle/capture-order'
import { SIDEWALL_LABELS, zonesWith } from './visual-preview'

const TABS: { id: CaptureMode; label: string }[] = [
  { id: 'flanc', label: 'Flanc' },
  { id: 'dibuix', label: 'Dibuix' },
]

/**
 * 4 · Escaneig i anàlisi, amb pestanyes Flanc / Dibuix.
 * TODO(Laia): càmera i càrrega de fitxers (usePhotoCapture), enviament, seguiment de l'anàlisi
 * (useProcessing), previsualització i correcció manual. Aquí només hi ha l'aspecte.
 */
export function CapturePage() {
  const navigate = useNavigate()
  const [tab, setTab] = useState<CaptureMode>('flanc')
  // PROVISIONAL: roda des del paràmetre ?roda= (per defecte, la primera de l'ordre).
  // TODO(Laia): roda actual des de l'estat.
  const [params] = useSearchParams()
  const requested = params.get('roda')
  const wheel: WheelId = WHEEL_IDS.find((id) => id === requested) ?? CAPTURE_ORDER[0]

  // Navegació PROVISIONAL del prototip: no fa cap foto.
  const onPrimary = () => (tab === 'flanc' ? setTab('dibuix') : navigate(ROUTES.exterior))

  return (
    <AppShell
      route="capture"
      title={`${wheel} · ${WHEEL_POSITIONS[wheel].label}`}
      primary={
        <Button variant="primary" size="lg" icon={<Camera className="size-5" aria-hidden />} onClick={onPrimary}>
          {tab === 'flanc' ? 'Capturar flanc' : 'Capturar dibuix'}
        </Button>
      }
      secondary={
        <>
          <Button variant="secondary" icon={<ImageUp className="size-4" aria-hidden />} pending>
            Galeria
          </Button>
          <Button variant="ghost" icon={<ArrowRight className="size-4" aria-hidden />} onClick={() => navigate(ROUTES.exterior)}>
            Saltar (prototip)
          </Button>
        </>
      }
    >
      <div className="mx-auto grid w-full max-w-5xl gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <div className="flex flex-col gap-3">
          <div role="tablist" aria-label="Tipus de foto" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg-2 p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`min-h-10 rounded-lg text-sm font-semibold transition ${
                  tab === t.id ? 'bg-surface-3 text-fg' : 'text-muted hover:text-fg-2'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <CaptureGuide mode={tab} className="max-h-[56dvh] lg:max-h-none" />
        </div>

        <div className="flex flex-col gap-3">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Anàlisi</p>
              <StatusBadge status="pendent" size="sm" />
            </div>
            <p className="mt-1 text-xs text-muted">
              Cada foto s'analitza en segon pla mentre passes a la següent.
            </p>
          </Card>

          {tab === 'dibuix' ? (
            <Card>
              <TreadZones zones={zonesWith('pendent')} compact />
            </Card>
          ) : (
            <Card heading="Dades del flanc">
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                {SIDEWALL_LABELS.map((f) => (
                  <div key={f.label} className="flex min-w-0 items-baseline justify-between gap-2 border-b border-line pb-1.5">
                    <dt className="truncate text-xs text-muted">{f.label}</dt>
                    <dd className="font-mono text-sm">—</dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  )
}
