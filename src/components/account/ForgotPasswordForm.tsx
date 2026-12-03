'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, MailCheck } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { forgotPasswordSchema } from '@/shared'
import { isApiError } from '../../lib/api'
import { applyServerError } from '../../lib/forms'
import { useForgotPassword } from '../../lib/session'
import { EASE } from '../ui/primitives'
import { Accent, AuthScreen } from './AuthScreen'
import { FormAlert, SubmitButton, TextField } from './fields'

type In = z.input<typeof forgotPasswordSchema>
type Out = z.output<typeof forgotPasswordSchema>

export function ForgotPasswordForm() {
  const forgot = useForgotPassword()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const { control, handleSubmit, setError, formState } = useForm<In, unknown, Out>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await forgot.mutateAsync(values)
      setSentTo(values.email)
    } catch (e) {
      if (isApiError(e) && e.status === 429) {
        setError('root.server', { type: 'server', message: 'You’ve asked for a few links already. Please wait a few minutes, then try again.' })
      } else if (isApiError(e) && !e.unavailable) {
        // Never reveal whether an account exists
        setSentTo(values.email)
      } else {
        applyServerError(e, setError, ['email'])
      }
    }
  })

  return (
    <AuthScreen
      eyebrow="Password help"
      title={
        <>
          Forgot your <Accent>password?</Accent>
        </>
      }
      subtitle="Enter the email you signed up with and we’ll send you a link to choose a new one."
      footer={
        <Link href="/account/login" className="inline-flex items-center gap-1.5 pointer-coarse:min-h-10 font-medium text-bone underline-offset-4 hover:text-ember-fg hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
        </Link>
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {sentTo ? (
          <motion.div
            key="sent"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE }}
            className="space-y-5"
            role="status"
            data-testid="forgot-sent"
          >
            <span className="grid h-14 w-14 place-items-center rounded-2xl border border-ember/30 bg-ember/10 text-ember-fg">
              <MailCheck className="h-6 w-6" />
            </span>
            <p className="text-[15px] leading-relaxed text-bone/90">
              If an account exists for <span className="font-medium text-bone">{sentTo}</span>, we&apos;ve sent a link to reset your password. It
              works for 30 minutes.
            </p>
            <p className="text-sm text-mist">Nothing arrived? Check your spam folder, or try again in a few minutes.</p>
            <button type="button" onClick={() => setSentTo(null)} className="text-sm font-medium text-ember-fg underline-offset-4 hover:underline">
              Use a different email
            </button>
          </motion.div>
        ) : (
          <motion.form
            key="form"
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: EASE }}
            onSubmit={onSubmit}
            noValidate
            className="space-y-5"
            aria-label="Request a reset link"
          >
            <TextField control={control} name="email" label="Email" type="email" autoComplete="email" placeholder="you@example.com" inputMode="email" />
            <FormAlert message={formState.errors.root?.server?.message} testId="form-error" />
            <SubmitButton pending={forgot.isPending}>{forgot.isPending ? 'Sending…' : 'Send reset link'}</SubmitButton>
          </motion.form>
        )}
      </AnimatePresence>
    </AuthScreen>
  )
}
