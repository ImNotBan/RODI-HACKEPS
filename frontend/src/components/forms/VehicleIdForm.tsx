/**
 * Formulari d'identificació del vehicle: matrícula (obligatòria), marca i model.
 *
 * És un component controlat per props: la pàgina decideix on es desa
 * (normalment useInspectionStore().setVehicle) i cap on es navega després.
 */

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Camera } from 'lucide-react'
import { ScanOverlay } from '../capture/ScanOverlay'
import { useObjectUrl } from '../../hooks/useObjectUrl'
import { readPlate, type PlateReading } from '../../services/plate.service'
import type { VehicleDraft } from '../../store/inspection.store'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { ErrorSummary } from './ManualCorrectionForm'
import {
  validateVehicle,
  normalizePlate,
  isSpanishPlate,
  type FieldErrors,
  type VehicleField,
  type VehicleFormValues,
} from './validation'

export interface VehicleIdFormProps {
  defaultValues?: Partial<VehicleDraft> | null
  onSubmit: (vehicle: VehicleDraft) => void
  submitLabel?: string
  /** Permet enviar-lo des d'un botó de fora amb `<Button type="submit" form={id}>`. */
  id?: string
  /** Amaga el botó propi (quan l'envia el botó principal de la pantalla). */
  hideSubmit?: boolean
  plateHint?: string
}

export function VehicleIdForm({
  defaultValues,
  onSubmit,
  submitLabel = 'Continuar',
  id,
  hideSubmit = false,
  plateHint = 'Obligatòria.',
}: VehicleIdFormProps) {
  const [values, setValues] = useState<VehicleFormValues>({
    plate: normalizePlate(defaultValues?.plate ?? ''),
    make: defaultValues?.make ?? '',
    model: defaultValues?.model ?? '',
    // Edmon: quilòmetres (opcionals)
    mileage_km: defaultValues?.mileage_km != null ? String(defaultValues.mileage_km) : '',
  })
  const [errors, setErrors] = useState<FieldErrors<VehicleField>>({})
  const fileInput = useRef<HTMLInputElement>(null)
  const controller = useRef<AbortController | null>(null)
  const [photo, setPhoto] = useState<File | null>(null)
  const photoUrl = useObjectUrl(photo)
  const [reading, setReading] = useState<PlateReading | null>(null)
  const [processing, setProcessing] = useState(false)
  useEffect(() => () => controller.current?.abort(), [])
  const lowConfidence = reading?.ok && reading.result.confidence < 0.8
  const photograph = async (image: File) => {
    controller.current?.abort()
    const pending = new AbortController()
    controller.current = pending
    setPhoto(image)
    setReading(null)
    setProcessing(true)
    const next = await readPlate(image, pending.signal)
    if (pending.signal.aborted) return
    setReading(next)
    setProcessing(false)
    setPhoto(null)
    if (next.ok) {
      setValues((current) => ({ ...current, plate: next.result.plate ?? '' }))
      setErrors((current) => ({ ...current, plate: undefined }))
    }
  }

  const update = (field: VehicleField) => (value: string) => {
    if (field === 'plate') {
      value = normalizePlate(value)
      controller.current?.abort()
      setProcessing(false)
      setPhoto(null)
      setReading(null)
    }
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
    <form id={id} noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
      {/* Edmon: matrícula a tota l'amplada i la càmera al costat, amb la mateixa alçada (52 px) */}
      <div className="flex items-start gap-2">
        <Input
          label="Matrícula"
          name="plate"
          required
          value={values.plate}
          onChange={(event) => update('plate')(event.target.value)}
          error={errors.plate}
          inputMode="text"
          autoCapitalize="characters"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="next"
          placeholder="0000 XXX"
          mono
          hint={reading?.ok ? `Llegida de la foto · revisa-la${lowConfidence ? ' · Confiança baixa' : ''}` : plateHint}
          className={`min-w-0 flex-1 [&_input]:text-xl ${lowConfidence ? '[&_input]:!border-change' : ''}`}
        />
        <Button
          onClick={() => fileInput.current?.click()}
          icon={<Camera className="size-5 shrink-0" aria-hidden />}
          aria-label="Fotografiar la matrícula"
          className="mt-[26px] min-h-[52px] shrink-0 px-3.5"
        >
          Foto
        </Button>
        <input ref={fileInput} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Fotografiar matrícula" onChange={(event) => {
          const image = event.target.files?.[0]
          event.target.value = ''
          if (image) void photograph(image)
        }} />
      </div>
      {photoUrl && processing && <ScanOverlay active label="Analitzant la matrícula…" className="w-32 rounded-lg">
        <img src={photoUrl} alt="Foto de la matrícula" className="h-24 w-32 object-cover" />
      </ScanOverlay>}
      <div aria-live="polite" className="space-y-1 text-xs text-fg-2">
        {reading && (reading.ok ? reading.result.mock : reading.mock) && <p>Simulat</p>}
        {reading && !reading.ok && <p role="alert">{reading.message}</p>}
        {values.plate && !isSpanishPlate(values.plate) && <p className="text-change">No encaixa amb el format espanyol actual (4 xifres i 3 lletres sense vocals). Revisa-la; pots continuar.</p>}
      </div>
      <Input
        label="Quilòmetres"
        name="mileage_km"
        value={values.mileage_km ?? ''}
        onChange={(event) => update('mileage_km')(event.target.value)}
        error={errors.mileage_km}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        enterKeyHint="next"
        placeholder="Opcional"
        suffix="km"
        className="[&_input]:num"
      />
      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Marca"
          name="make"
          value={values.make}
          onChange={(event) => update('make')(event.target.value)}
          error={errors.make}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="next"
          placeholder="Opcional"
        />
        <Input
          label="Model"
          name="model"
          value={values.model}
          onChange={(event) => update('model')(event.target.value)}
          error={errors.model}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          placeholder="Opcional"
        />
      </div>
      <ErrorSummary count={Object.values(errors).filter(Boolean).length} />
      {!hideSubmit && (
        <Button type="submit" variant="primary" size="lg" block>
          {submitLabel}
        </Button>
      )}
    </form>
  )
}
