import { ArrowRight, Check, Circle, Plus, Trash2, Upload } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { VehicleViewer } from '../components/vehicle/VehicleViewer'
import { DamageDetailPanel } from '../components/results/DamageDetailPanel'
import { ALL_PENDING, PREVIEW_MARKERS } from './visual-preview'

/**
 * 5 · Carrosseria 360°. Guia circular i marcadors de danys.
 * TODO(Laia): gravar o carregar el vídeo (useVideoCapture), enviar-lo, rebre els danys,
 * afegir-ne o descartar-ne.
 */
export function ExteriorPage() {
  const navigate = useNavigate()
  const [selected, setSelected] = useState<string | null>(null)
  // TODO(Laia): danys des de l'estat. Ara són només marcadors per veure la interacció.
  const damages = PREVIEW_MARKERS
  const current = damages.find((d) => d.id === selected) ?? null

  return (
    <AppShell
      route="exterior"
      primary={
        <Button variant="primary" size="lg" icon={<Circle className="size-4 fill-current" aria-hidden />} pending>
          Gravar volta
        </Button>
      }
      secondary={
        <>
          <Button variant="secondary" icon={<Upload className="size-4" aria-hidden />} pending>
            Carregar vídeo
          </Button>
          <Button variant="ghost" icon={<ArrowRight className="size-4" aria-hidden />} onClick={() => navigate(ROUTES.review)}>
            Revisió
          </Button>
        </>
      }
    >
      <div className="mx-auto grid w-full max-w-5xl gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
        <div className="flex flex-col gap-3">
          <div className="relative h-[320px] rounded-2xl border border-line bg-bg-2 p-3 sm:h-[400px] lg:h-[520px]">
            <VehicleViewer
              wheels={ALL_PENDING}
              damages={damages}
              selectedDamage={selected}
              onSelectDamage={setSelected}
              showOrbit
              showLabels={false}
            />
            <span className="absolute top-3 left-3 rounded-md bg-surface/80 px-2 py-1 font-mono text-sm">00:00</span>
          </div>
          <Card heading="Com fer la volta">
            <ol className="list-inside list-decimal space-y-1 text-sm text-fg-2">
              <li>Comença al davant dret, on has acabat l'última roda.</li>
              <li>Camina a poc a poc al voltant del vehicle.</li>
              <li>Mantén tot el cotxe dins de la pantalla.</li>
            </ol>
            <p className="mt-2 text-xs text-muted">Distància i durada: pendent del protocol de l'equip de visió.</p>
          </Card>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold tracking-wider text-muted uppercase">Danys</p>
            <Button variant="ghost" icon={<Plus className="size-4" aria-hidden />} className="min-h-9 px-2" pending>
              Afegir dany
            </Button>
          </div>
          <ul className="flex flex-col gap-2">
            {damages.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => setSelected(d.id)}
                  className={`flex min-h-14 w-full items-center gap-3 rounded-xl border bg-surface px-3 text-left hover:bg-surface-2 ${
                    selected === d.id ? 'border-rodi' : 'border-line'
                  }`}
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-fg text-sm font-bold text-bg">
                    {d.number}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">Zona —</span>
                    <span className="block text-xs text-muted">Tipus —</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <DamageDetailPanel
        open={current !== null}
        onClose={() => setSelected(null)}
        number={current?.number ?? null}
        actions={
          <div className="flex gap-2 [&>*]:flex-1">
            <Button variant="secondary" icon={<Trash2 className="size-4" aria-hidden />} pending>
              Descartar
            </Button>
            <Button variant="primary" icon={<Check className="size-4" aria-hidden />} pending>
              Confirmar
            </Button>
          </div>
        }
      />
    </AppShell>
  )
}
