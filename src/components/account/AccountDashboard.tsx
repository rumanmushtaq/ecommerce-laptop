'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { AnimatePresence, motion } from 'motion/react'
import { BadgeCheck, CloudOff, KeyRound, Loader2, LogOut, Mail, PackageOpen, Pencil, Phone, User, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { changePasswordSchema, customerProfileSchema, type CustomerProfileInput, type SessionCustomer } from '@/shared'
import { friendlyMessage, isApiError } from '../../lib/api'
import { applyServerError } from '../../lib/forms'
import {
  firstName,
  formatPhone,
  useChangePassword,
  useLogout,
  useMe,
  useResendVerification,
  useSessionCustomer,
  useUpdateProfile,
} from '../../lib/session'
import { EASE, MagneticButton } from '../ui/primitives'
import { Accent } from './AuthScreen'
import { FormAlert, PasswordField, SubmitButton, TextField } from './fields'

function Card({ title, icon, children, action, className = '', delay = 0 }: { title: string; icon: ReactNode; children: ReactNode; action?: ReactNode; className?: string; delay?: number }) {
  return (
    <section className={`glass rise-in relative overflow-hidden rounded-[26px] p-5 sm:p-7 ${className}`} style={{ animationDelay: `${delay}s` }} aria-label={title}>
      <div aria-hidden className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-ember/40 to-transparent" />
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 text-lg font-medium tracking-tight">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-gradient-to-br from-graphite to-ink text-ember">{icon}</span>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3.5 border-b border-white/[0.06] py-3.5 last:border-0">
      <span className="mt-0.5 text-mist">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="eyebrow !text-[10px]">{label}</p>
        <div className="mt-1 break-words text-[15px] text-bone">{children}</div>
      </div>
    </div>
  )
}

/* ------------------------------ Profile ------------------------------ */

type ProfileIn = z.input<typeof customerProfileSchema>
type ProfileOut = z.output<typeof customerProfileSchema>

function ProfileForm({ customer, onDone }: { customer: SessionCustomer; onDone: () => void }) {
  const update = useUpdateProfile()
  const { control, handleSubmit, setError, formState } = useForm<ProfileIn, unknown, ProfileOut>({
    resolver: zodResolver(customerProfileSchema),
    defaultValues: { name: customer.name, phone: formatPhone(customer.phone) },
  })

  const onSubmit = handleSubmit(async (values) => {
    // Send only what changed
    const patch: CustomerProfileInput = {}
    if (values.name !== undefined && values.name !== customer.name) patch.name = values.name
    if (values.phone !== undefined && values.phone !== customer.phone) patch.phone = values.phone
    if (patch.name === undefined && patch.phone === undefined) {
      setError('root.server', { type: 'server', message: 'Nothing has changed yet.' })
      return
    }
    try {
      await update.mutateAsync(patch)
      onDone()
    } catch (e) {
      applyServerError(e, setError, ['name', 'phone'], { PHONE_TAKEN: 'phone' })
    }
  })

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" aria-label="Edit profile">
      <TextField control={control} name="name" label="Full name" autoComplete="name" />
      <TextField control={control} name="phone" label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" hint="e.g. 0300 1234567" />
      <FormAlert message={formState.errors.root?.server?.message ?? formState.errors.root?.message} testId="profile-error" />
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <MagneticButton type="button" variant="ghost" size="lg" onClick={onDone} className="w-full sm:w-auto">
          Cancel
        </MagneticButton>
        <SubmitButton pending={update.isPending} className="sm:flex-1">
          {update.isPending ? 'Saving…' : 'Save changes'}
        </SubmitButton>
      </div>
    </form>
  )
}

function ProfileCard({ customer }: { customer: SessionCustomer }) {
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const resend = useResendVerification()

  return (
    <Card
      title="Profile"
      icon={<User className="h-[18px] w-[18px]" />}
      delay={0.1}
      action={
        <button
          type="button"
          onClick={() => {
            setEditing((e) => !e)
            setSaved(false)
          }}
          data-cursor="hover"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 px-3.5 text-[13px] text-bone/80 transition-colors hover:border-white/20 hover:text-bone"
        >
          {editing ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
          {editing ? 'Close' : 'Edit'}
        </button>
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {editing ? (
          <motion.div key="edit" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.35, ease: EASE }}>
            <ProfileForm
              customer={customer}
              onDone={() => {
                setEditing(false)
                setSaved(true)
              }}
            />
          </motion.div>
        ) : (
          <motion.div key="view" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.35, ease: EASE }}>
            <Row icon={<User className="h-4 w-4" />} label="Name">
              <span data-testid="profile-name">{customer.name}</span>
            </Row>
            <Row icon={<Mail className="h-4 w-4" />} label="Email">
              <span className="flex flex-wrap items-center gap-2">
                <span data-testid="profile-email">{customer.email}</span>
                {customer.emailVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-ember/30 bg-ember/10 px-2 py-0.5 text-[11px] font-medium text-ember">
                    <BadgeCheck className="h-3.5 w-3.5" /> Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-mist">Not verified</span>
                )}
              </span>
              {!customer.emailVerified && (
                <div className="mt-3 space-y-3">
                  <button
                    type="button"
                    onClick={() => resend.mutate()}
                    disabled={resend.isPending || resend.isSuccess}
                    data-cursor="hover"
                    className="inline-flex h-9 items-center gap-2 rounded-full bg-white/[0.06] px-4 text-[13px] font-medium text-bone transition-colors hover:bg-white/10 disabled:opacity-60"
                  >
                    {resend.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {resend.isSuccess ? 'Link sent' : 'Resend verification'}
                  </button>
                  <FormAlert tone="success" testId="resend-ok" message={resend.isSuccess ? `We've sent a new link to ${customer.email}. It works for 48 hours.` : undefined} />
                  <FormAlert testId="resend-error" message={resend.isError ? friendlyMessage(resend.error) : undefined} />
                </div>
              )}
            </Row>
            <Row icon={<Phone className="h-4 w-4" />} label="Mobile">
              <span data-testid="profile-phone">{formatPhone(customer.phone)}</span>
            </Row>
            <FormAlert tone="success" message={saved ? 'Profile updated.' : undefined} />
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}

/* ------------------------------ Password ------------------------------ */

const passwordFormSchema = changePasswordSchema
  .and(z.object({ confirmPassword: z.string().min(1, 'Confirm your new password') }))
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: "Passwords don't match" })

type PasswordIn = z.input<typeof passwordFormSchema>
type PasswordOut = z.output<typeof passwordFormSchema>

function PasswordCard() {
  const change = useChangePassword()
  const [done, setDone] = useState(false)
  const { control, handleSubmit, setError, reset, formState } = useForm<PasswordIn, unknown, PasswordOut>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setDone(false)
    try {
      await change.mutateAsync({ currentPassword, newPassword })
      reset()
      setDone(true)
    } catch (e) {
      applyServerError(e, setError, ['currentPassword', 'newPassword'], { WRONG_PASSWORD: 'currentPassword' })
    }
  })

  return (
    <Card title="Password" icon={<KeyRound className="h-[18px] w-[18px]" />} delay={0.18}>
      <form onSubmit={onSubmit} noValidate className="space-y-5" aria-label="Change password">
        <PasswordField control={control} name="currentPassword" label="Current password" autoComplete="current-password" />
        <PasswordField control={control} name="newPassword" label="New password" autoComplete="new-password" hint="At least 8 characters." />
        <PasswordField control={control} name="confirmPassword" label="Confirm new password" autoComplete="new-password" />
        <FormAlert message={formState.errors.root?.server?.message} testId="password-error" />
        <FormAlert tone="success" testId="password-ok" message={done ? 'Password changed. Other devices have been signed out.' : undefined} />
        <SubmitButton pending={change.isPending}>{change.isPending ? 'Updating…' : 'Update password'}</SubmitButton>
      </form>
    </Card>
  )
}

/* ------------------------------ Page ------------------------------ */

function OrdersCard() {
  return (
    <Card title="My orders" icon={<PackageOpen className="h-[18px] w-[18px]" />} delay={0.26} className="lg:col-span-2">
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center" data-testid="orders-empty">
        <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.03] text-mist">
          <PackageOpen className="h-6 w-6" />
        </span>
        <p className="mt-4 text-[15px] font-medium text-bone">Orders you place will show here</p>
        <p className="mt-1 max-w-sm text-sm text-mist">Track deliveries, download invoices and start warranty claims, all from this page.</p>
        <a href="/#products" className="mt-6 text-sm font-medium text-ember underline-offset-4 hover:underline" data-cursor="hover">
          Browse laptops
        </a>
      </div>
    </Card>
  )
}

function Skeleton() {
  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-8" aria-busy="true" aria-label="Loading your account">
      <div className="h-24 w-72 animate-pulse rounded-3xl bg-white/[0.04]" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-80 animate-pulse rounded-[26px] bg-white/[0.04]" />
        <div className="h-80 animate-pulse rounded-[26px] bg-white/[0.04]" />
      </div>
    </div>
  )
}

export function AccountDashboard() {
  const router = useRouter()
  const me = useMe()
  const { customer, status } = useSessionCustomer()
  const logout = useLogout()
  const leaving = useRef(false)

  // Signed-out visitors go to sign in, and come back here afterwards
  useEffect(() => {
    if (status === 'signedOut' && !leaving.current) router.replace('/account/login?next=/account')
  }, [status, router])

  const signOut = () => {
    leaving.current = true
    logout.mutate(undefined, { onSettled: () => router.replace('/') })
  }

  if (status !== 'signedIn' || !customer) {
    if (me.isError && !(isApiError(me.error) && me.error.status === 401)) {
      return (
        <div className="glass rise-in mx-auto w-full max-w-[480px] rounded-[28px] p-7 sm:p-9" data-testid="account-unavailable">
          <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-bone/80">
            <CloudOff className="h-6 w-6" />
          </span>
          <h1 className="mt-6 text-[2rem] font-medium leading-tight tracking-[-0.04em]">
            Taking a <Accent>breather.</Accent>
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-mist">{friendlyMessage(me.error)} Your bag and wishlist are safe.</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <MagneticButton type="button" onClick={() => me.refetch()} disabled={me.isFetching}>
              {me.isFetching && <Loader2 className="h-4 w-4 animate-spin" />}
              Try again
            </MagneticButton>
            <MagneticButton type="button" variant="ghost" onClick={() => router.push('/')}>
              Back to store
            </MagneticButton>
          </div>
        </div>
      )
    }
    return <Skeleton />
  }

  return (
    <div className="mx-auto w-full max-w-[1100px]">
      <div className="mb-10 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="rise-in">
          <p className="eyebrow mb-4 flex items-center gap-3">
            <span className="h-px w-8 bg-ember" />
            My account
          </p>
          <h1 className="text-[clamp(2.3rem,5.5vw,4rem)] font-medium leading-[0.98] tracking-[-0.045em]">
            Hello, <Accent>{firstName(customer)}.</Accent>
          </h1>
        </div>
        <MagneticButton type="button" variant="ghost" onClick={signOut} disabled={logout.isPending} className="rise-in self-start sm:self-auto">
          {logout.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
          Sign out
        </MagneticButton>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ProfileCard customer={customer} />
        <PasswordCard />
        <OrdersCard />
      </div>
    </div>
  )
}
