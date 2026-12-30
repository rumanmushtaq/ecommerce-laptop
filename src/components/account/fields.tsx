'use client'

import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, CheckCircle2, Eye, EyeOff, Info, Loader2 } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form'
import { EASE, MagneticButton } from '../ui/primitives'

export const inputClass =
  'peer h-12 w-full rounded-2xl border bg-fg/[0.03] px-4 text-[15px] text-bone placeholder:text-mist/50 outline-none transition-[border-color,background,box-shadow] duration-300 focus:bg-fg/[0.05] focus:shadow-[0_0_0_4px_rgba(255,122,26,0.12)]'

interface BaseFieldProps<TIn extends FieldValues, TOut> {
  control: Control<TIn, unknown, TOut>
  name: FieldPath<TIn>
  label: string
  hint?: ReactNode
  autoComplete?: string
  placeholder?: string
  disabled?: boolean
}

export function FieldShell({
  id,
  label,
  hint,
  error,
  children,
  aside,
}: {
  id: string
  label: string
  hint?: ReactNode
  error?: string
  children: ReactNode
  aside?: ReactNode
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-bone/85">
          {label}
        </label>
        {aside}
      </div>
      {children}
      <AnimatePresence initial={false} mode="wait">
        {error ? (
          <motion.p
            key="error"
            id={`${id}-error`}
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="flex items-center gap-1.5 text-[12.5px] text-danger"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {error}
          </motion.p>
        ) : hint ? (
          <motion.p key="hint" id={`${id}-hint`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[12.5px] text-mist">
            {hint}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

/** A labelled text input bound to react-hook-form through a Controller. */
export function TextField<TIn extends FieldValues, TOut>({
  control,
  name,
  label,
  hint,
  autoComplete,
  placeholder,
  disabled,
  type = 'text',
  inputMode,
  aside,
}: BaseFieldProps<TIn, TOut> & {
  type?: 'text' | 'email' | 'tel'
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
  aside?: ReactNode
}) {
  const id = useId()
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FieldShell id={id} label={label} hint={hint} error={fieldState.error?.message} aside={aside}>
          <input
            {...field}
            value={(field.value as string | undefined) ?? ''}
            id={id}
            type={type}
            inputMode={inputMode}
            autoComplete={autoComplete}
            placeholder={placeholder}
            disabled={disabled}
            aria-invalid={!!fieldState.error}
            aria-describedby={fieldState.error ? `${id}-error` : hint ? `${id}-hint` : undefined}
            className={`${inputClass} ${fieldState.error ? 'border-danger-line/60' : 'border-fg/10 hover:border-fg/20 focus:border-ember/70 light:focus:border-ember-fg'}`}
          />
        </FieldShell>
      )}
    />
  )
}

/** Password input with a show / hide toggle. */
export function PasswordField<TIn extends FieldValues, TOut>({
  control,
  name,
  label,
  hint,
  autoComplete = 'current-password',
  placeholder,
  disabled,
  aside,
}: BaseFieldProps<TIn, TOut> & { aside?: ReactNode }) {
  const id = useId()
  const [shown, setShown] = useState(false)
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FieldShell id={id} label={label} hint={hint} error={fieldState.error?.message} aside={aside}>
          <div className="relative">
            <input
              {...field}
              value={(field.value as string | undefined) ?? ''}
              id={id}
              type={shown ? 'text' : 'password'}
              autoComplete={autoComplete}
              placeholder={placeholder}
              disabled={disabled}
              aria-invalid={!!fieldState.error}
              aria-describedby={fieldState.error ? `${id}-error` : hint ? `${id}-hint` : undefined}
              className={`${inputClass} pr-12 ${fieldState.error ? 'border-danger-line/60' : 'border-fg/10 hover:border-fg/20 focus:border-ember/70 light:focus:border-ember-fg'}`}
            />
            <button
              type="button"
              onClick={() => setShown((s) => !s)}
              aria-label={shown ? 'Hide password' : 'Show password'}
              aria-pressed={shown}
              data-cursor="hover"
              className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl pointer-coarse:right-1 pointer-coarse:h-10 pointer-coarse:w-10 text-mist transition-colors hover:bg-fg/[0.06] hover:text-bone"
            >
              {shown ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
            </button>
          </div>
        </FieldShell>
      )}
    />
  )
}

type Tone = 'error' | 'info' | 'success'

const toneStyles: Record<Tone, { box: string; icon: ReactNode }> = {
  error: { box: 'border-danger-line/25 bg-danger-line/[0.07] text-danger-soft', icon: <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> },
  info: { box: 'border-fg/10 bg-fg/[0.04] text-bone/85', icon: <Info className="mt-0.5 h-4 w-4 shrink-0 text-ember-fg" /> },
  success: { box: 'border-ember/25 bg-ember/[0.08] text-bone', icon: <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ember-fg" /> },
}

/** Form-level message (server errors, confirmations). Animates in and out. */
export function FormAlert({ message, tone = 'error', testId }: { message?: ReactNode; tone?: Tone; testId?: string }) {
  return (
    <AnimatePresence initial={false}>
      {message ? (
        <motion.div
          key={tone}
          role={tone === 'error' ? 'alert' : 'status'}
          data-testid={testId}
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
          className="overflow-hidden"
        >
          <div className={`flex gap-2.5 rounded-2xl border px-4 py-3 text-[13.5px] leading-snug ${toneStyles[tone].box}`}>
            {toneStyles[tone].icon}
            <div>{message}</div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

export function SubmitButton({ pending, disabled, children, className = '' }: { pending?: boolean; disabled?: boolean; children: ReactNode; className?: string }) {
  return (
    <MagneticButton type="submit" size="lg" disabled={pending || disabled} aria-busy={pending} className={`w-full ${className}`}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </MagneticButton>
  )
}
