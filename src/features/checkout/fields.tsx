'use client'

import { ChevronDown } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form'
import { FieldShell, inputClass } from '@/components/account/fields'

interface Props<TIn extends FieldValues, TOut> {
  control: Control<TIn, unknown, TOut>
  name: FieldPath<TIn>
  label: string
  hint?: ReactNode
  aside?: ReactNode
  disabled?: boolean
}

const borderFor = (error: boolean) => (error ? 'border-danger-line/60' : 'border-fg/10 hover:border-fg/20 focus:border-ember/70 light:focus:border-ember-fg')

/** A native select (best on phones) bound through a Controller, styled like the account text fields. */
export function SelectField<TIn extends FieldValues, TOut>({
  control,
  name,
  label,
  hint,
  aside,
  disabled,
  options,
  placeholder,
  autoComplete,
  toValue = (v) => v,
}: Props<TIn, TOut> & {
  options: readonly { value: string | number; label: string }[]
  placeholder?: string
  autoComplete?: string
  /** Turns the select's string back into the form's type (e.g. Number) */
  toValue?: (v: string) => unknown
}) {
  const id = useId()
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FieldShell id={id} label={label} hint={hint} error={fieldState.error?.message} aside={aside}>
          <div className="relative">
            <select
              ref={field.ref}
              name={field.name}
              id={id}
              value={(field.value as string | number | undefined) ?? ''}
              onChange={(e) => field.onChange(toValue(e.target.value))}
              onBlur={field.onBlur}
              disabled={disabled}
              autoComplete={autoComplete}
              aria-invalid={!!fieldState.error}
              aria-describedby={fieldState.error ? `${id}-error` : hint ? `${id}-hint` : undefined}
              className={`${inputClass} appearance-none pr-11 ${field.value === '' || field.value === undefined ? 'text-mist/70' : ''} ${borderFor(!!fieldState.error)}`}
            >
              {placeholder !== undefined && (
                <option value="" disabled>
                  {placeholder}
                </option>
              )}
              {options.map((o) => (
                <option key={o.value} value={o.value} className="bg-coal text-bone">
                  {o.label}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" />
          </div>
        </FieldShell>
      )}
    />
  )
}

/** Multi-line text bound through a Controller, with a live character count. */
export function TextAreaField<TIn extends FieldValues, TOut>({
  control,
  name,
  label,
  hint,
  aside,
  disabled,
  placeholder,
  maxLength,
  rows = 3,
}: Props<TIn, TOut> & { placeholder?: string; maxLength?: number; rows?: number }) {
  const id = useId()
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const value = (field.value as string | undefined) ?? ''
        return (
          <FieldShell
            id={id}
            label={label}
            hint={hint}
            error={fieldState.error?.message}
            aside={aside ?? (maxLength ? <span className="font-mono text-[11px] text-mist/70">{`${value.length}/${maxLength}`}</span> : undefined)}
          >
            <textarea
              {...field}
              value={value}
              id={id}
              rows={rows}
              maxLength={maxLength}
              placeholder={placeholder}
              disabled={disabled}
              aria-invalid={!!fieldState.error}
              aria-describedby={fieldState.error ? `${id}-error` : hint ? `${id}-hint` : undefined}
              className={`${inputClass} h-auto resize-y py-3 leading-relaxed ${borderFor(!!fieldState.error)}`}
            />
          </FieldShell>
        )
      }}
    />
  )
}
