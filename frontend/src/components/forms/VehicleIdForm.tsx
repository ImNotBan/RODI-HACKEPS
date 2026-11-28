/**
 * Formulari d'identificació del vehicle: matrícula (obligatòria), marca i model.
 *
 * És un component controlat per props: la pàgina decideix on es desa
 * (normalment useInspectionStore().setVehicle) i cap on es navega després.
 */

import { useState, type FormEvent } from 'react'
import type { VehicleDraft } from '../../store/inspection.store'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { ErrorSummary } from './ManualCorrectionForm'
import {
  validateVehicle,
  type FieldErrors,
  type VehicleField,
  type VehicleFormValues,
} from './validation'

export interface VehicleIdFormProps {
  defaultValues?: Partial<VehicleDraft> | null
  onSubmit: (vehicle: VehicleDraft) => void
  submitLabel?: string
}

export function VehicleIdForm({ defaultValues, onSubmit, submitLabel = 'Continuar' }: VehicleIdFormProps) {
  const [values, setValues] = useState<VehicleFormValues>({
    plate: defaultValues?.plate ?? '',
    make: defaultValues?.make ?? '',
    model: defaultValues?.model ?? '',
  })
  const [errors, setErrors] = useState<FieldErrors<VehicleField>>({})

  const update = (field: VehicleField) => (value: string) => {
    setValues((current) => ({ ...current, [field]: value }))
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }))
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validation = validateVehicle(values)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setErrors({})
    onSubmit(validation.value)
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Input
        label="Matrícula *"
        name="plate"
        required
        value={values.plate}
        onChange={(event) => update('plate')(event.target.value)}
        error={errors.plate}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        placeholder="0000 XXX"
        mono
        hint="Obligatòria."
      />
      <Input
        label="Marca"
        name="make"
        value={values.make}
        onChange={(event) => update('make')(event.target.value)}
        error={errors.make}
        autoComplete="off"
      />
      <Input
        label="Model"
        name="model"
        value={values.model}
        onChange={(event) => update('model')(event.target.value)}
        error={errors.model}
        autoComplete="off"
      />
      <ErrorSummary count={Object.values(errors).filter(Boolean).length} />
      <Button type="submit" variant="primary" size="lg" block>
        {submitLabel}
      </Button>
    </form>
  )
}
