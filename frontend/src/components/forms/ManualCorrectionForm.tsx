/**
 * Correcció manual de flanc i profunditat (FR-09): permet continuar quan l'anàlisi automàtica falla
 * o s'equivoca. Es pot precarregar amb el resultat de l'API perquè l'usuari corregeixi, no reescrigui.
 *
 * Components controlats per props: la pàgina desa amb setSidewallCorrection / setTreadCorrection.
 */

import { useState, type FormEvent } from 'react'
import type { SidewallResult, TreadResult } from '../../services/api-types'
import type { SidewallCorrection, TreadCorrection } from '../../store/inspection.store'
import { FormField } from './FormField'
import {
  SIDEWALL_REQUIRED_FIELDS,
  TREAD_FIELDS,
  TREAD_MM_RANGE,
  treadMinimum,
  validateSidewall,
  validateTread,
  type FieldErrors,
  type SidewallField,
  type SidewallFormValues,
  type TreadField,
  type TreadFormValues,
} from './validation'

const toText = (value: number | string | null | undefined): string =>
  value === null || value === undefined ? '' : String(value).replace('.', ',')

function FormActions({ onCancel }: { onCancel?: () => void }) {
  return (
    <div className="flex gap-2">
      {onCancel && (
        <button type="button" onClick={onCancel} className="rounded-md border border-neutral-600 px-4 py-2">
          Cancel·lar
        </button>
      )}
      <button type="submit" className="flex-1 rounded-md bg-neutral-100 px-4 py-2 font-semibold text-neutral-950">
        Desar correcció
      </button>
    </div>
  )
}

// --- Flanc ------------------------------------------------------------------

const SIDEWALL_FIELDS: { field: SidewallField; label: string; numeric: boolean; hint?: string }[] = [
  { field: 'width_mm', label: 'Amplada (mm)', numeric: true, hint: 'p. ex. 205' },
  { field: 'aspect_ratio', label: 'Perfil (%)', numeric: true, hint: 'p. ex. 55' },
  { field: 'construction', label: 'Construcció', numeric: false, hint: 'p. ex. R' },
  { field: 'rim_inches', label: 'Llanta (polzades)', numeric: true, hint: 'p. ex. 16' },
  { field: 'load_index', label: 'Índex de càrrega', numeric: true, hint: 'p. ex. 91' },
  { field: 'load_kg', label: 'Càrrega (kg)', numeric: true },
  { field: 'speed_index', label: 'Índex de velocitat', numeric: false, hint: 'p. ex. V' },
  { field: 'speed_kmh', label: 'Velocitat (km/h)', numeric: true },
  { field: 'dot_week', label: 'DOT: setmana', numeric: true, hint: '1–53' },
  { field: 'dot_year', label: 'DOT: any', numeric: true, hint: 'p. ex. 2023' },
]

export interface SidewallCorrectionFormProps {
  /** Resultat de l'API o correcció anterior per precarregar el formulari. */
  initialValue?: SidewallResult | SidewallCorrection | null
  onSubmit: (correction: SidewallCorrection) => void
  onCancel?: () => void
}

export function SidewallCorrectionForm({ initialValue, onSubmit, onCancel }: SidewallCorrectionFormProps) {
  const [values, setValues] = useState<SidewallFormValues>(
    () =>
      Object.fromEntries(
        SIDEWALL_FIELDS.map(({ field }) => [field, toText(initialValue?.[field])]),
      ) as SidewallFormValues,
  )
  const [errors, setErrors] = useState<FieldErrors<SidewallField>>({})

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validation = validateSidewall(values)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setErrors({})
    onSubmit(validation.value)
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="mb-2 font-semibold">Correcció manual del flanc</legend>
        {SIDEWALL_FIELDS.map(({ field, label, numeric, hint }) => (
          <FormField
            key={field}
            label={label}
            name={field}
            hint={hint}
            required={SIDEWALL_REQUIRED_FIELDS.includes(field)}
            value={values[field]}
            onChange={(event) => {
              const value = event.target.value
              setValues((current) => ({ ...current, [field]: value }))
              if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }))
            }}
            error={errors[field]}
            inputMode={numeric ? 'numeric' : 'text'}
            autoCapitalize={numeric ? undefined : 'characters'}
            autoComplete="off"
          />
        ))}
      </fieldset>
      <FormActions onCancel={onCancel} />
    </form>
  )
}

// --- Profunditat ------------------------------------------------------------

const TREAD_LABELS: Record<TreadField, string> = {
  inner_mm: 'Interior (mm)',
  center_mm: 'Centre (mm)',
  outer_mm: 'Exterior (mm)',
}

export interface TreadCorrectionFormProps {
  initialValue?: TreadResult | TreadCorrection | null
  onSubmit: (correction: TreadCorrection) => void
  onCancel?: () => void
}

export function TreadCorrectionForm({ initialValue, onSubmit, onCancel }: TreadCorrectionFormProps) {
  const [values, setValues] = useState<TreadFormValues>({
    inner_mm: toText(initialValue?.inner_mm),
    center_mm: toText(initialValue?.center_mm),
    outer_mm: toText(initialValue?.outer_mm),
  })
  const [errors, setErrors] = useState<FieldErrors<TreadField>>({})

  const preview = validateTread(values)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!preview.ok) {
      setErrors(preview.errors)
      return
    }
    setErrors({})
    onSubmit(preview.value)
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <fieldset className="grid grid-cols-3 gap-3">
        <legend className="mb-2 font-semibold">Correcció manual de la profunditat</legend>
        {TREAD_FIELDS.map((field) => (
          <FormField
            key={field}
            label={TREAD_LABELS[field]}
            name={field}
            required
            value={values[field]}
            onChange={(event) => {
              const value = event.target.value
              setValues((current) => ({ ...current, [field]: value }))
              if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }))
            }}
            error={errors[field]}
            inputMode="decimal"
            autoComplete="off"
            placeholder="4,6"
          />
        ))}
      </fieldset>
      <p className="text-sm opacity-80" aria-live="polite">
        {preview.ok
          ? `Mínim: ${toText(treadMinimum(preview.value))} mm`
          : `Valors entre ${TREAD_MM_RANGE.min} i ${TREAD_MM_RANGE.max} mm. Es pot fer servir la coma decimal.`}
      </p>
      <FormActions onCancel={onCancel} />
    </form>
  )
}
