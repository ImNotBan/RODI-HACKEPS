/**
 * Correcció manual de flanc i profunditat (FR-09): permet continuar quan l'anàlisi automàtica falla
 * o s'equivoca. Es pot precarregar amb el resultat de l'API perquè l'usuari corregeixi, no reescrigui.
 *
 * Components controlats per props: la pàgina desa amb setSidewallCorrection / setTreadCorrection.
 */

import { useState, type FormEvent } from 'react'
import type { SidewallResult, TreadResult } from '../../services/api-types'
import type { SidewallCorrection, TreadCorrection } from '../../store/inspection.store'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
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

/**
 * «Aplicar», no «Desar»: la correcció només viu a l'estat del frontend; l'API no té cap endpoint
 * per desar-la (docs/api.md · Operacions sense contracte HTTP, Q-17).
 */
function FormActions({ onCancel, submitting = false }: { onCancel?: () => void; submitting?: boolean }) {
  return (
    <div className="flex gap-2 [&>*]:flex-1">
      {onCancel && (
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel·lar
        </Button>
      )}
      <Button type="submit" variant="primary" disabled={submitting} aria-busy={submitting}>
        {submitting ? 'Validant…' : 'Aplicar correcció'}
      </Button>
    </div>
  )
}

/**
 * Resum d'errors anunciat pels lectors de pantalla. Cal perquè ui/Input (Edmon) mostra l'error
 * del camp però no l'anuncia (no té role="alert").
 */
export function ErrorSummary({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <p role="alert" className="text-sm text-crit">
      {count === 1 ? 'Hi ha 1 camp per revisar.' : `Hi ha ${count} camps per revisar.`}
    </p>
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
  /** Valors en text que tenen prioritat sobre initialValue (p. ex. el que ha llegit el servidor). */
  prefill?: Partial<SidewallFormValues>
  /** Errors que es mostren d'entrada (p. ex. camps que el servidor demana revisar). */
  initialErrors?: FieldErrors<SidewallField>
  /**
   * Es crida amb una correcció que ja ha passat la validació local. Pot ser asíncrona
   * (validació al servidor): si retorna errors de camp, es mostren i el formulari continua obert.
   */
  onSubmit: (correction: SidewallCorrection) => void | Promise<FieldErrors<SidewallField> | void>
  onCancel?: () => void
}

export function SidewallCorrectionForm({
  initialValue,
  prefill,
  initialErrors,
  onSubmit,
  onCancel,
}: SidewallCorrectionFormProps) {
  const [values, setValues] = useState<SidewallFormValues>(
    () =>
      Object.fromEntries(
        SIDEWALL_FIELDS.map(({ field }) => [field, prefill?.[field] ?? toText(initialValue?.[field])]),
      ) as SidewallFormValues,
  )
  const [errors, setErrors] = useState<FieldErrors<SidewallField>>(initialErrors ?? {})
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    const validation = validateSidewall(values)
    if (!validation.ok) {
      setErrors(validation.errors)
      return
    }
    setErrors({})
    setSubmitting(true)
    try {
      const serverErrors = await onSubmit(validation.value)
      if (serverErrors && Object.keys(serverErrors).length > 0) setErrors(serverErrors)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="col-span-2 mb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">
          Correcció manual del flanc
        </legend>
        {SIDEWALL_FIELDS.map(({ field, label, numeric, hint }) => (
          <Input
            key={field}
            label={SIDEWALL_REQUIRED_FIELDS.includes(field) ? `${label} *` : label}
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
      <p className="text-xs text-muted">* Camps obligatoris.</p>
      <ErrorSummary count={Object.values(errors).filter(Boolean).length} />
      <FormActions onCancel={onCancel} submitting={submitting} />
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
        <legend className="col-span-3 mb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">
          Correcció manual de la profunditat
        </legend>
        {TREAD_FIELDS.map((field) => (
          <Input
            key={field}
            label={`${TREAD_LABELS[field]} *`}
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
      <p className="text-sm text-fg-2" aria-live="polite">
        {preview.ok
          ? `Mínim: ${toText(treadMinimum(preview.value))} mm`
          : `Valors entre ${TREAD_MM_RANGE.min} i ${TREAD_MM_RANGE.max} mm. Es pot fer servir la coma decimal.`}
      </p>
      <ErrorSummary count={Object.values(errors).filter(Boolean).length} />
      <FormActions onCancel={onCancel} />
    </form>
  )
}
