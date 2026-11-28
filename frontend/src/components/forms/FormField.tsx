/**
 * Camp de formulari amb etiqueta i error accessibles.
 *
 * TEMPORAL: elements HTML natius amb l'estil mínim. Quan l'Edmon lliuri components/ui (Input),
 * aquest component l'ha de fer servir per dins; la lògica de validació no canvia.
 */

import { useId, type InputHTMLAttributes } from 'react'

export interface FormFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string
  error?: string
  hint?: string
}

export function FormField({ label, error, hint, required, ...inputProps }: FormFieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {required && <span aria-hidden> *</span>}
      </label>
      <input
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="rounded-md border border-neutral-600 bg-transparent px-3 py-2 aria-invalid:border-red-500"
        {...inputProps}
      />
      {hint && (
        <p id={hintId} className="text-xs opacity-70">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs text-red-500">
          {error}
        </p>
      )}
    </div>
  )
}
