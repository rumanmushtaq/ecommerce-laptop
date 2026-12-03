'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, LinkIcon } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { resetPasswordSchema } from '@/shared'
import { isApiError } from '../../lib/api'
import { applyServerError } from '../../lib/forms'
import { useResetPassword } from '../../lib/session'
import { MagneticButton } from '../ui/primitives'
import { Accent, AuthScreen } from './AuthScreen'
import { FormAlert, PasswordField, SubmitButton } from './fields'
import { StatePanel } from './StatePanel'

// The shared schema's password rule plus a confirmation that must match it
const formSchema = resetPasswordSchema
  .pick({ password: true })
  .extend({ confirmPassword: z.string().min(1, 'Confirm your new password') })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: "Passwords don't match" })

type In = z.input<typeof formSchema>
type Out = z.output<typeof formSchema>

export function ResetPasswordForm({ token }: { token: string | null }) {
  const router = useRouter()
  const reset = useResetPassword()
  const tokenOk = resetPasswordSchema.shape.token.safeParse(token ?? '').success
  const [state, setState] = useState<'form' | 'done' | 'expired'>(tokenOk ? 'form' : 'expired')
  const { control, handleSubmit, setError, formState } = useForm<In, unknown, Out>({
    resolver: zodResolver(formSchema),
    defaultValues: { password: '', confirmPassword: '' },
  })

  const onSubmit = handleSubmit(async ({ password }) => {
    try {
      await reset.mutateAsync({ token: token ?? '', password })
      setState('done')
    } catch (e) {
      if (isApiError(e) && e.code === 'INVALID_TOKEN') setState('expired')
      else applyServerError(e, setError, ['password'])
    }
  })

  return (
    <AuthScreen
      eyebrow="Reset password"
      title={
        state === 'expired' ? (
          <>
            This link has <Accent>expired.</Accent>
          </>
        ) : state === 'done' ? (
          <>
            You&apos;re all <Accent>set.</Accent>
          </>
        ) : (
          <>
            Choose a new <Accent>password.</Accent>
          </>
        )
      }
      subtitle={state === 'form' ? 'Make it at least 8 characters. You’ll be signed out everywhere else.' : undefined}
      footer={
        state !== 'done' && (
          <Link href="/account/login" className="font-medium text-bone underline-offset-4 hover:text-ember-fg hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-10 pointer-coarse:items-center">
            Back to sign in
          </Link>
        )
      }
    >
      {state === 'expired' ? (
        <StatePanel
          icon={<LinkIcon className="h-6 w-6" />}
          tone="muted"
          testId="reset-expired"
          actions={
            <MagneticButton type="button" onClick={() => router.push('/account/forgot-password')} className="w-full sm:w-auto">
              Request a new link
            </MagneticButton>
          }
        >
          <p>Reset links work once and only for 30 minutes. This one is no longer valid.</p>
          <p className="text-sm text-mist">Ask for a fresh link and we&apos;ll email it right away.</p>
        </StatePanel>
      ) : state === 'done' ? (
        <StatePanel
          icon={<CheckCircle2 className="h-6 w-6" />}
          testId="reset-done"
          actions={
            <MagneticButton type="button" onClick={() => router.push('/account/login')} className="w-full sm:w-auto">
              Sign in
            </MagneticButton>
          }
        >
          <p>Your password has been changed. Sign in with your new password to continue.</p>
        </StatePanel>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5" aria-label="Choose a new password">
          <PasswordField control={control} name="password" label="New password" autoComplete="new-password" hint="At least 8 characters." />
          <PasswordField control={control} name="confirmPassword" label="Confirm new password" autoComplete="new-password" />
          <FormAlert message={formState.errors.root?.server?.message} testId="form-error" />
          <SubmitButton pending={reset.isPending}>{reset.isPending ? 'Saving…' : 'Save new password'}</SubmitButton>
        </form>
      )}
    </AuthScreen>
  )
}
