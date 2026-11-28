import { ArrowRight, ScanLine } from 'lucide-react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { VehicleIdForm } from '../components/forms/VehicleIdForm'
import { useInspectionStore, type VehicleDraft } from '../store/inspection.store'

const FORM_ID = 'vehicle-form'

/**
 * 2 · Dades del vehicle.
 * - «Començar pneumàtics» valida i desa la matrícula (obligatòria), la marca i el model.
 * - «Ometre» continua sense dades del vehicle: la inspecció no queda bloquejada.
 * Marca i model són text lliure: el contracte (VehicleResult) els té com a string i no hi ha catàleg.
 */
export function VehiclePage() {
  const navigate = useNavigate()
  const vehicle = useInspectionStore((state) => state.vehicle)
  const setVehicle = useInspectionStore((state) => state.setVehicle)
  const startInspection = useInspectionStore((state) => state.startInspection)

  /** Si s'arriba aquí sense passar per Inici, es comença la inspecció (no esborra res si ja n'hi ha una). */
  const ensureStarted = () => {
    if (useInspectionStore.getState().startedAt === null) startInspection()
  }

  const onSubmit = (draft: VehicleDraft) => {
    ensureStarted()
    setVehicle(draft)
    navigate(ROUTES.tires)
  }

  const skip = () => {
    ensureStarted()
    navigate(ROUTES.tires)
  }

  return (
    <AppShell
      route="vehicle"
      title="Nou vehicle"
      primary={
        <Button type="submit" form={FORM_ID} variant="primary" size="lg" icon={<ArrowRight className="size-5" aria-hidden />}>
          Començar pneumàtics
        </Button>
      }
      secondary={
        <Button variant="ghost" onClick={skip}>
          Ometre
        </Button>
      }
    >
      <div className="mx-auto flex w-full max-w-lg flex-col gap-8 lg:pt-6">
        <div className="flex flex-col gap-2">
          <p className="label-caps">Identificació</p>
          <h2 className="font-display text-[40px] leading-[0.95] font-semibold">Quin cotxe entra?</h2>
          <p className="text-[15px] leading-[22px] text-fg-2">
            La matrícula identifica la inspecció a l'informe. Marca i model són opcionals.
          </p>
        </div>

        <div>
          <VehicleIdForm
            id={FORM_ID}
            hideSubmit
            defaultValues={vehicle}
            onSubmit={onSubmit}
            plateHint="Obligatòria per continuar. Si no la tens a mà, fes «Ometre»."
          />
        </div>

        {/* TODO(Laia): només si backend ofereix lectura de matrícula (no hi ha endpoint a docs/api.md) */}
        <Button variant="secondary" icon={<ScanLine className="size-4" aria-hidden />} pending className="min-h-12">
          Llegir amb la càmera
        </Button>
      </div>
    </AppShell>
  )
}
