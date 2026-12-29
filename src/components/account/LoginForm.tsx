'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { loginSchema } from '@/shared'
import { isApiError } from '../../lib/api'
import { applyServerError } from '../../lib/forms'
import { useLogin, useMe, useSessionCustomer } from '../../lib/session'
import { Accent, AuthScreen } from './AuthScreen'
import { FormAlert, PasswordField, SubmitButton, TextField } from './fields'

type In = z.input<typeof loginSchema>
type Out = z.output<typeof loginSchema>

export function LoginForm({ next }: { next: string }) {
  const router = useRouter()
  useMe()
  const status = useSessionCustomer((s) => s.status)
  const login = useLogin()
  const { control, handleSubmit, setError, formState } = useForm<In, unknown, Out>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  // Already signed in (e.g. opened the login page from a bookmark): carry on to where they were going
  useEffect(() => {
    if (status === 'signedIn') router.replace(next)
  }, [status, next, router])

  const onSubmit = handleSubmit(async (values) => {
    try {
      await login.mutateAsync(values)
      router.replace(next)
    } catch (e) {
      if (isApiError(e) && e.code === 'INVALID_CREDENTIALS') {
        setError('root.server', { type: 'server', message: "That email and password don't match. Check them and try again." })
      } else {
        applyServerError(e, setError, ['email', 'password'])
      }
    }
  })

  const withNext = next !== '/account' ? `?next=${encodeURIComponent(next)}` : ''

  return (
    <AuthScreen
      eyebrow="Sign in"
      title={
        <>
          Welcome <Accent>back.</Accent>
        </>
      }
      subtitle="Sign in to track your orders and check out faster."
      footer={
        <>
          New to Elite IT Traders?{' '}
          <Link href={`/account/register${withNext}`} className="font-medium text-bone underline-offset-4 hover:text-ember-fg hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5" aria-label="Sign in">
        <TextField control={control} name="email" label="Email" type="email" autoComplete="email" placeholder="you@example.com" inputMode="email" />
        <PasswordField
          control={control}
          name="password"
          label="Password"
          autoComplete="current-password"
          aside={
            <Link href="/account/forgot-password" className="text-[13px] text-mist underline-offset-4 hover:text-ember-fg hover:underline pointer-coarse:-my-2.5 pointer-coarse:inline-block pointer-coarse:py-2.5">
              Forgot password?
            </Link>
          }
        />
        <FormAlert message={formState.errors.root?.server?.message} testId="form-error" />
        <SubmitButton pending={login.isPending}>{login.isPending ? 'Signing in…' : 'Sign in'}</SubmitButton>
      </form>
    </AuthScreen>
  )
}
