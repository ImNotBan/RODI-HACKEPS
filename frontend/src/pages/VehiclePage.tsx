import { ArrowRight, ScanLine } from 'lucide-react'
import { useNavigate } from 'react-router'
import { AppShell } from '../app/AppShell'
import { ROUTES } from '../app/routes'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'

/**
 * 2 · Dades del vehicle. Només l'aspecte dels camps.
 * TODO(Laia): VehicleIdForm (validació, desar a l'estat). Camps definitius segons el contracte (docs/api.md).
 */
export function VehiclePage() {
  const navigate = useNavigate()
  const goTires = () => navigate(ROUTES.tires)

  return (
    <AppShell
      route="vehicle"
      title="Nou vehicle"
      primary={
        <Button variant="primary" size="lg" icon={<ArrowRight className="size-5" aria-hidden />} onClick={goTires}>
          Començar pneumàtics
        </Button>
      }
      secondary={
        <Button variant="ghost" onClick={goTires}>
          Ometre
        </Button>
      }
    >
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 lg:pt-6">
        <Card>
          <Input
            label="Matrícula"
            placeholder="____ ___"
            mono
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            hint="Es pot ometre: la inspecció no queda bloquejada."
            className="[&_input]:min-h-14 [&_input]:text-center [&_input]:text-xl"
          />
        </Card>

        {/* TODO(Laia): només si backend ofereix lectura de matrícula */}
        <Button variant="secondary" icon={<ScanLine className="size-4" aria-hidden />} pending>
          Llegir amb la càmera · opcional
        </Button>

        <Card heading="Altres camps · a acordar amb backend">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Marca" options={[]} disabled />
            <Select label="Model" options={[]} disabled />
          </div>
        </Card>
      </div>
    </AppShell>
  )
}
