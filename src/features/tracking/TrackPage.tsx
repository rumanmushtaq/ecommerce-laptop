'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, PackageSearch, Search } from 'lucide-react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { Accent } from '@/components/account/AuthScreen'
import { FormAlert, TextField } from '@/components/account/fields'
import { MagneticButton } from '@/components/ui/primitives'
import { isApiError } from '@/lib/api'
import { applyServerError } from '@/lib/forms'
import { rememberPhone, useLinkPhone } from '@/lib/link-phone'
import { formatPhone } from '@/lib/session'
import { trackQuerySchema } from '@/shared'
import { useTrack } from './api'
import { TrackingDetails } from './TrackingDetails'

type In = z.input<typeof trackQuerySchema>
type Out = z.output<typeof trackQuerySchema>

export const NOT_FOUND_MESSAGE = "We couldn't find an order with that number and mobile number. Please check both — they're in your confirmation email."

export function TrackPage() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const rawNumber = params.get('number') ?? ''
  // The phone never goes in the query string: a link carries it in #phone=… (read once, then removed from the
  // address bar) and the form keeps what was typed in memory
  const link = useLinkPhone(rawNumber)
  const [typedPhone, setTypedPhone] = useState<string | null>(null)
  const rawPhone = typedPhone ?? link.phone ?? ''

  // /track?number=NX-10042#phone=… opens straight onto the result
  const query = useMemo(() => {
    const parsed = trackQuerySchema.safeParse({ number: rawNumber, phone: rawPhone })
    return parsed.success ? parsed.data : null
  }, [rawNumber, rawPhone])
  const track = useTrack(query)

  const { control, handleSubmit, setError, setValue, trigger, formState } = useForm<In, unknown, Out>({
    resolver: zodResolver(trackQuerySchema),
    defaultValues: { number: rawNumber, phone: '' },
  })
  useEffect(() => {
    if (link.phone) setValue('phone', formatPhone(link.phone))
  }, [link.phone, setValue])

  // A deep link with a malformed number or phone shows what's wrong straight away
  useEffect(() => {
    if (link.ready && (rawNumber || rawPhone) && !query) void trigger()
  }, [link.ready, rawNumber, rawPhone, query, trigger])

  // Same calm answer whether the number or the phone was wrong
  const { error, errorUpdatedAt } = track
  useEffect(() => {
    if (!error) return
    if (isApiError(error) && error.status === 404) setError('root.server', { type: 'server', message: NOT_FOUND_MESSAGE })
    else applyServerError(error, setError, ['number', 'phone'])
  }, [error, errorUpdatedAt, setError])

  const onSubmit = handleSubmit((values) => {
    const same = query && query.number === values.number && query.phone === values.phone
    if (same) void track.refetch()
    else {
      rememberPhone(values.number, values.phone)
      setTypedPhone(values.phone)
      if (values.number !== rawNumber) router.replace(`${pathname}?${new URLSearchParams({ number: values.number })}`, { scroll: false })
    }
  })

  const loading = (!!rawNumber && !link.ready) || (!!query && track.isPending)
  const fetching = track.isFetching

  return (
    <div className="mx-auto max-w-[1280px] section-pad pb-28 pt-28 lg:pt-32">
      <header className="mb-8 rise-in">
        <p className="eyebrow mb-4 flex items-center gap-3">
          <span className="h-px w-8 bg-ember" />
          Order tracking
        </p>
        <h1 className="text-[clamp(2.2rem,5vw,3.6rem)] font-medium leading-[1] tracking-[-0.045em]">
          Where&apos;s my <Accent>order?</Accent>
        </h1>
        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-mist">Enter your order number and the mobile number you checked out with. No account needed.</p>
      </header>

      <form onSubmit={onSubmit} noValidate aria-label="Track an order" className="glass mb-8 rounded-[26px] p-5 sm:p-7">
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-start">
          <TextField control={control} name="number" label="Order number" placeholder="NX-10042" autoComplete="off" hint="Starts with NX-" />
          <TextField control={control} name="phone" label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" hint="The one on your order" />
          <MagneticButton type="submit" size="lg" className="w-full md:mt-[28px] md:w-auto" disabled={fetching} aria-busy={fetching}>
            {fetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Track order
          </MagneticButton>
        </div>
        <div className="mt-4 empty:hidden">
          <FormAlert message={formState.errors.root?.server?.message} testId="track-error" />
        </div>
      </form>

      {loading ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_460px]" aria-busy="true" aria-label="Loading your order">
          <div className="h-[30rem] animate-pulse rounded-[26px] bg-fg/[0.04]" />
          <div className="h-80 animate-pulse rounded-[26px] bg-fg/[0.04]" />
        </div>
      ) : query && track.data && !track.isError ? (
        <TrackingDetails view={track.data} phone={query.phone} />
      ) : !query && !rawNumber ? (
        <div className="flex flex-col items-center rounded-[26px] border border-dashed border-fg/10 px-6 py-14 text-center" data-testid="track-idle">
          <span className="grid h-14 w-14 place-items-center rounded-2xl border border-fg/10 bg-fg/[0.03] text-mist">
            <PackageSearch className="h-6 w-6" />
          </span>
          <p className="mt-4 text-[15px] font-medium text-bone">Your order&apos;s journey shows here</p>
          <p className="mt-1 max-w-sm text-sm text-mist">From our warehouse to your door: every step, the courier and the rider&apos;s tracking number.</p>
        </div>
      ) : null}
    </div>
  )
}
