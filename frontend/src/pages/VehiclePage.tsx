import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { VehicleIdForm } from '../components/forms/VehicleIdForm'
import { useInspectionStore, type VehicleDraft } from '../store/inspection.store'

const FORM_ID = 'vehicle-form'

/**
 * 2 · Dades del vehicle.
 * - «Passar als pneumàtics» valida i desa la matrícula (obligatòria), els km, la marca i el model.
 * - «Continuar sense matrícula» no bloqueja la inspecció.
 * Marca i model són text lliure: el contracte (VehicleResult) els té com a string i no hi ha catàleg.
 */
export function VehiclePage() {
  const navigate = useNavigate()
  const vehicle = useInspectionStore((state) => state.vehicle)
  const setVehicle = useInspectionStore((state) => state.setVehicle)
  const startInspection = useInspectionStore((state) => state.startInspection)
  // Edmon: el botó principal s'activa només amb una matrícula vàlida.
  const [plateValid, setPlateValid] = useState(false)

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
      title="Vehicle"
      primary={
        <Button type="submit" form={FORM_ID} disabled={!plateValid} variant="primary" size="lg" icon={<ArrowRight className="size-5" aria-hidden />}>
          Passar als pneumàtics
        </Button>
      }
      secondary={
        <Button variant="link" onClick={skip}>
          Continuar sense matrícula
        </Button>
      }
    >
      <div className="mx-auto flex w-full max-w-lg flex-col gap-6 lg:pt-4">
        <div className="flex flex-col gap-1.5">
          <h2 className="font-display text-[32px] leading-9 font-semibold">Quin cotxe entra?</h2>
          <p className="text-[15px] leading-[22px] text-fg-2">La matrícula identifica l'informe. La resta és opcional.</p>
        </div>

        <VehicleIdForm
          id={FORM_ID}
          hideSubmit
          defaultValues={vehicle}
          onSubmit={onSubmit}
          plateHint="Escriu-la o fes-ne una foto."
          onPlateValidChange={setPlateValid}
        />
      </div>
    </AppShell>
  )
}
