'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check } from 'lucide-react'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { TermsDialog } from '@/features/terms/TermsDialog'
import { customerRegisterSchema } from '@/shared'
import { applyServerError } from '../../lib/forms'
import { useRegister } from '../../lib/session'
import { Accent, AuthScreen } from './AuthScreen'
import { FormAlert, PasswordField, SubmitButton, TextField } from './fields'

type In = z.input<typeof customerRegisterSchema>
type Out = z.output<typeof customerRegisterSchema>

export function RegisterForm({ next, prefill }: { next: string; prefill?: { name?: string; email?: string } }) {
  const router = useRouter()
  const register = useRegister()
  const termsId = useId()
  const [accepted, setAccepted] = useState(false)
  const [termsOpen, setTermsOpen] = useState(false)
  const { control, handleSubmit, setError, formState } = useForm<In, unknown, Out>({
    resolver: zodResolver(customerRegisterSchema),
    defaultValues: { name: prefill?.name ?? '', email: prefill?.email ?? '', phone: '', password: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await register.mutateAsync(values)
      router.replace(next)
    } catch (e) {
      applyServerError(e, setError, ['name', 'email', 'phone', 'password'], { EMAIL_TAKEN: 'email', PHONE_TAKEN: 'phone' })
    }
  })

  const withNext = next !== '/account' ? `?next=${encodeURIComponent(next)}` : ''

  return (
    <AuthScreen
      eyebrow="Create account"
      title={
        <>
          Join the <Accent>night shift.</Accent>
        </>
      }
      subtitle="One account for orders, warranty and faster checkout."
      footer={
        <>
          Already have an account?{' '}
          <Link href={`/account/login${withNext}`} className="font-medium text-bone underline-offset-4 hover:text-ember-fg hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5" aria-label="Create account">
        <TextField control={control} name="name" label="Full name" autoComplete="name" placeholder="Ayesha Khan" />
        <TextField control={control} name="email" label="Email" type="email" autoComplete="email" placeholder="you@example.com" inputMode="email" />
        <TextField
          control={control}
          name="phone"
          label="Mobile number"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="0300 1234567"
          hint="Pakistani mobile, e.g. 0300 1234567. We use it for delivery updates."
        />
        <PasswordField control={control} name="password" label="Password" autoComplete="new-password" hint="At least 8 characters." />
        <FormAlert message={formState.errors.root?.server?.message} testId="form-error" />
        <div className="flex items-start gap-3">
          <span className="relative mt-px grid h-[22px] w-[22px] shrink-0 place-items-center">
            {/* Ticking opens the terms; only Accept in there ticks the box. Unticking is direct. */}
            <input
              id={termsId}
              type="checkbox"
              checked={accepted}
              onChange={() => (accepted ? setAccepted(false) : setTermsOpen(true))}
              className="peer absolute inset-0 cursor-pointer appearance-none rounded-[7px] border border-fg/25 bg-fg/[0.03] transition-colors duration-200 before:absolute before:-inset-2.5 hover:border-ember checked:border-ember checked:bg-ember"
            />
            <Check aria-hidden strokeWidth={3} className="pointer-events-none relative h-3.5 w-3.5 scale-50 text-night opacity-0 transition duration-300 ease-out-expo peer-checked:scale-100 peer-checked:opacity-100" />
          </span>
          <p className="text-[13.5px] leading-relaxed text-mist">
            <label htmlFor={termsId} className="cursor-pointer">
              I have read and agree to the
            </label>{' '}
            <button type="button" onClick={() => setTermsOpen(true)} className="tap-area font-medium text-bone underline decoration-fg/30 underline-offset-4 transition-colors hover:text-ember-fg hover:decoration-current">
              Terms &amp; Conditions
            </button>
          </p>
        </div>
        <SubmitButton pending={register.isPending} disabled={!accepted} className="disabled:cursor-not-allowed">
          {register.isPending ? 'Creating account…' : 'Create account'}
        </SubmitButton>
        <p className="text-center text-xs leading-relaxed text-mist/80">We&apos;ll email you a link to confirm your address.</p>
      </form>
      <TermsDialog
        open={termsOpen}
        onClose={() => setTermsOpen(false)}
        onAccept={() => {
          setAccepted(true)
          setTermsOpen(false)
        }}
      />
    </AuthScreen>
  )
}
