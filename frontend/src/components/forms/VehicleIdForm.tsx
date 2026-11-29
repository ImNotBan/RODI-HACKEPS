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
  filterPlateInput,
  formatPlate,
  isValidPlate,
  normalizePlate,
  plateInputMode,
  MANUAL_PLATE_MAX,
  PLATE_FORMAT_HINT,
  PLATE_PHOTO_ENABLED,
  type PlateMode,
} from '../../lib/plate'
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
  /** Permet enviar-lo des d'un botó de fora amb `<Button type="submit" form={id}>`. */
  id?: string
  /** Amaga el botó propi (quan l'envia el botó principal de la pantalla). */
  hideSubmit?: boolean
  plateHint?: string
  /** Edmon: avisa quan la matrícula passa a ser vàlida o deixa de ser-ho (per activar el botó extern). */
  onPlateValidChange?: (valid: boolean) => void
}

export function VehicleIdForm({
  defaultValues,
  onSubmit,
  submitLabel = 'Continuar',
  id,
  hideSubmit = false,
  plateHint = 'Obligatòria.',
  onPlateValidChange,
}: VehicleIdFormProps) {
  // Edmon: una matrícula desada que no encaixa amb el format actual s'obre en mode manual.
  const initialPlate = normalizePlate(defaultValues?.plate ?? '')
  const [plateMode, setPlateMode] = useState<PlateMode>(
    initialPlate && !isValidPlate(initialPlate, 'spanish') ? 'manual' : 'spanish',
  )
  const plateBox = useRef<HTMLDivElement>(null)
  const [values, setValues] = useState<VehicleFormValues>({
    plate: filterPlateInput(initialPlate, initialPlate && !isValidPlate(initialPlate, 'spanish') ? 'manual' : 'spanish').value,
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
      // Edmon: la lectura de la foto passa per la mateixa màscara que el teclat.
      setValues((current) => ({ ...current, plate: filterPlateInput(next.result.plate ?? '', plateMode).value }))
      setErrors((current) => ({ ...current, plate: undefined }))
    }
  }

  const rejectKey = () => {
    // Reinicia l'animació sense remuntar el camp (no es perd el focus).
    const box = plateBox.current
    if (box) {
      box.classList.remove('plate-shake')
      void box.offsetWidth
      box.classList.add('plate-shake')
    }
    navigator.vibrate?.(15)
  }

  const update = (field: VehicleField) => (value: string, strategy: 'skip' | 'prefix' = 'skip') => {
    if (field === 'plate') {
      // Edmon: màscara mentre s'escriu; en enganxar, només la part vàlida des del principi.
      const filtered = filterPlateInput(value, plateMode, strategy)
      if (filtered.rejected) rejectKey()
      value = filtered.value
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
    const validation = validateVehicle(values, plateMode)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setErrors({})
    onSubmit(validation.value)
  }

  const plateValid = isValidPlate(values.plate, plateMode)
  useEffect(() => onPlateValidChange?.(plateValid), [plateValid, onPlateValidChange])
  const switchPlateMode = () => {
    // Edmon: una lectura de foto en curs es descarta (es va demanar amb l'altre format)
    controller.current?.abort()
    setProcessing(false)
    setPhoto(null)
    setReading(null)
    const next: PlateMode = plateMode === 'spanish' ? 'manual' : 'spanish'
    setPlateMode(next)
    setValues((current) => ({ ...current, plate: filterPlateInput(current.plate, next).value }))
    setErrors((current) => ({ ...current, plate: undefined }))
  }

  return (
    <form id={id} noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
      {/* Edmon: matrícula a tota l'amplada i la càmera al costat, amb la mateixa alçada (52 px) */}
      <div className="flex items-start gap-2">
        <div ref={plateBox} className="min-w-0 flex-1">
        <Input
          label="Matrícula"
          name="plate"
          required
          value={formatPlate(values.plate, plateMode)}
          onPaste={(event) => {
            // Edmon: s'enganxa normalitzat abans del límit de longitud (maxLength retallaria «1234 b.c-d»)
            event.preventDefault()
            const input = event.currentTarget
            const start = input.selectionStart ?? input.value.length
            const end = input.selectionEnd ?? input.value.length
            const text = event.clipboardData.getData('text')
            update('plate')(input.value.slice(0, start) + text + input.value.slice(end), 'prefix')
          }}
          onChange={(event) => update('plate')(event.target.value)}
          error={errors.plate}
          inputMode={plateInputMode(values.plate, plateMode)}
          maxLength={plateMode === 'spanish' ? 8 : MANUAL_PLATE_MAX}
          autoCapitalize="characters"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="next"
          placeholder={plateMode === 'spanish' ? '1234 BCD' : 'Lletres i xifres'}
          mono
          hint={reading?.ok ? `Llegida de la foto · revisa-la${lowConfidence ? ' · Confiança baixa' : ''}` : plateMode === 'manual' ? 'Format manual · antiga o estrangera.' : plateHint}
          className={`[&_input]:text-xl ${lowConfidence ? '[&_input]:!border-change' : ''}`}
        />
        </div>
        {PLATE_PHOTO_ENABLED && (
          <>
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
          </>
        )}
      </div>
      {photoUrl && processing && <ScanOverlay active label="Analitzant la matrícula…" className="w-32 rounded-lg">
        <img src={photoUrl} alt="Foto de la matrícula" className="h-24 w-32 object-cover" />
      </ScanOverlay>}
      <div aria-live="polite" className="space-y-1 text-xs text-fg-2">
        {reading && !reading.ok && <p role="alert">{reading.message}</p>}
        {plateMode === 'spanish' && !plateValid && !errors.plate && <p>{PLATE_FORMAT_HINT}</p>}
      </div>
      <button type="button" onClick={switchPlateMode} className="-mt-3 inline-flex min-h-11 items-center self-start px-1 text-xs text-fg-2 underline underline-offset-4 hover:text-rodi focus-visible:outline-2 focus-visible:outline-rodi">
        {plateMode === 'spanish' ? 'Matrícula antiga o estrangera' : 'Tornar al format actual (1234 BCD)'}
      </button>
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
        <Button type="submit" variant="primary" size="lg" block disabled={!plateValid}>
          {submitLabel}
        </Button>
      )}
    </form>
  )
}
