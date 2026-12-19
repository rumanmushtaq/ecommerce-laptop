'use client'

import { CheckCircle2, CloudOff, Loader2, MailX } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { verifyEmailSchema } from '@/shared'
import { friendlyMessage, isApiError } from '../../lib/api'
import { useMe, useResendVerification, useSessionCustomer, useVerifyEmail } from '../../lib/session'
import { MagneticButton } from '../ui/primitives'
import { Accent, AuthScreen } from './AuthScreen'
import { FormAlert } from './fields'
import { StatePanel } from './StatePanel'

export function VerifyEmail({ token }: { token: string | null }) {
  const router = useRouter()
  useMe()
  const status = useSessionCustomer((s) => s.status)
  const verified = useSessionCustomer((s) => s.customer?.emailVerified ?? false)
  const verify = useVerifyEmail()
  const resend = useResendVerification()
  const valid = verifyEmailSchema.safeParse({ token: token ?? '' }).success
  const started = useRef(false)

  // Verify once on load (the ref keeps React's dev double-effect from sending it twice)
  useEffect(() => {
    if (!valid || started.current) return
    started.current = true
    verify.mutate({ token: token! })
  }, [valid, token, verify])

  const invalid = !valid || (isApiError(verify.error) && verify.error.code === 'INVALID_TOKEN')
  const unavailable = valid && verify.isError && !invalid
  // The API answers a used link and an expired one alike; a shopper already verified just opened an old link again
  const state = invalid ? (verified ? 'already' : 'invalid') : verify.isSuccess ? 'done' : unavailable ? 'unavailable' : 'pending'

  return (
    <AuthScreen
      eyebrow="Email"
      title={
        state === 'done' ? (
          <>
            Email <Accent>verified.</Accent>
          </>
        ) : state === 'already' ? (
          <>
            Already <Accent>verified.</Accent>
          </>
        ) : state === 'invalid' ? (
          <>
            This link no longer <Accent>works.</Accent>
          </>
        ) : (
          <>
            Verifying your <Accent>email</Accent>
          </>
        )
      }
    >
      {state === 'pending' && (
        <StatePanel icon={<Loader2 className="h-6 w-6 animate-spin" />} tone="muted" testId="verify-pending">
          <p>One moment while we confirm your address…</p>
        </StatePanel>
      )}
      {state === 'done' && (
        <StatePanel
          icon={<CheckCircle2 className="h-6 w-6" />}
          testId="verify-done"
          actions={
            <MagneticButton type="button" onClick={() => router.push(status === 'signedIn' ? '/account' : '/account/login')} className="w-full sm:w-auto">
              {status === 'signedIn' ? 'Go to my account' : 'Sign in'}
            </MagneticButton>
          }
        >
          <p>Thanks — your email address is confirmed. Order updates and receipts will land in your inbox.</p>
        </StatePanel>
      )}
      {state === 'already' && (
        <StatePanel
          icon={<CheckCircle2 className="h-6 w-6" />}
          testId="verify-already"
          actions={
            <MagneticButton type="button" onClick={() => router.push('/account')} className="w-full sm:w-auto">
              Go to my account
            </MagneticButton>
          }
        >
          <p>This link was already used: your email address is confirmed. There&apos;s nothing more to do.</p>
        </StatePanel>
      )}
      {state === 'invalid' && (
        <StatePanel
          icon={<MailX className="h-6 w-6" />}
          tone="muted"
          testId="verify-invalid"
          actions={
            status === 'signedIn' ? (
              <MagneticButton type="button" onClick={() => resend.mutate()} disabled={resend.isPending || resend.isSuccess} className="w-full sm:w-auto">
                {resend.isSuccess ? 'Link sent' : 'Send a new link'}
              </MagneticButton>
            ) : (
              <MagneticButton type="button" onClick={() => router.push('/account/login?next=/account')} className="w-full sm:w-auto">
                Sign in to get a new link
              </MagneticButton>
            )
          }
        >
          <p>
            Verification links work once, for 48 hours. If you already used this one, your email is verified: just sign in. Otherwise,
            get a fresh link.
          </p>
          <FormAlert tone="success" message={resend.isSuccess ? 'A new link is on its way. Check your inbox.' : undefined} />
          <FormAlert message={resend.isError ? friendlyMessage(resend.error) : undefined} />
        </StatePanel>
      )}
      {state === 'unavailable' && (
        <StatePanel
          icon={<CloudOff className="h-6 w-6" />}
          tone="muted"
          testId="verify-unavailable"
          actions={
            <MagneticButton type="button" variant="ghost" onClick={() => verify.mutate({ token: token! })} className="w-full sm:w-auto">
              Try again
            </MagneticButton>
          }
        >
          <p>{friendlyMessage(verify.error)}</p>
        </StatePanel>
      )}
    </AuthScreen>
  )
}
