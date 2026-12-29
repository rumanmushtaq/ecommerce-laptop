'use client'

import { ArrowRight, Banknote, CheckCircle2, CloudOff, MapPin, PackageCheck, PhoneCall, SearchX, Truck, UserPlus } from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'
import { Accent } from '@/components/account/AuthScreen'
import { MagneticButton } from '@/components/ui/primitives'
import { useAccountOrder } from '@/features/orders/api'
import { deliveryWindow, ItemList, Panel, Totals } from '@/features/orders/ui'
import { useTrack } from '@/features/tracking/api'
import { friendlyMessage, isApiError } from '@/lib/api'
import { phoneFragment, useLinkPhone } from '@/lib/link-phone'
import { firstName, useMe, useSessionCustomer } from '@/lib/session'
import { formatPKR, trackQuerySchema, type TrackingView } from '@/shared'
import { useCheckoutStore } from './store'

const STEPS = [
  { icon: PhoneCall, title: 'We call to confirm', body: 'Within a few working hours, from our store number. Nothing ships until you say yes.' },
  { icon: PackageCheck, title: 'Checked and packed', body: 'Every machine is inspected, sealed and handed to the courier.' },
  { icon: Truck, title: 'On its way', body: 'You get the courier and tracking number by email and SMS.' },
  { icon: Banknote, title: 'Pay the rider in cash', body: 'Open the box and check it in front of the rider, then pay.' },
]

const primary = 'inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ember px-6 text-sm font-medium text-night transition-colors hover:bg-ember-hi'
const ghost = 'inline-flex h-12 items-center justify-center gap-2 rounded-full border border-fg/15 px-6 text-sm text-bone/85 transition-colors hover:bg-fg/5'

/** /order/NX-…#phone=… — the thank-you page right after checkout, built from GET /track (or the account copy). */
export function OrderConfirmation({ number }: { number: string }) {
  useMe()
  const { customer, status } = useSessionCustomer()
  const { phone, ready } = useLinkPhone(number)
  const lookup = useMemo(() => {
    const parsed = trackQuerySchema.safeParse({ number, phone: phone ?? '' })
    return parsed.success ? parsed.data : null
  }, [number, phone])
  const tracked = useTrack(lookup)
  const own = useAccountOrder(number, ready && !lookup && status === 'signedIn')
  const q = lookup ? tracked : own
  const trackHref = `/track?${new URLSearchParams({ number: lookup?.number ?? number })}${lookup ? phoneFragment(lookup.phone) : ''}`

  if (!ready) return <Skeleton />
  if (!lookup && status === 'signedOut') {
    return (
      <Message icon={<SearchX className="h-6 w-6" />} title="Find your order" body={`To see ${number}, enter the mobile number you checked out with.`} testId="order-need-phone">
        <Link href={trackHref} className={primary}>
          Track this order <ArrowRight className="h-4 w-4" />
        </Link>
      </Message>
    )
  }
  if (q.isError) {
    if (isApiError(q.error) && q.error.status === 404)
      return (
        <Message icon={<SearchX className="h-6 w-6" />} title="We couldn't find this order" body="The order number or mobile number doesn't match. Check the link in your confirmation email." testId="order-not-found">
          <Link href="/track" className={primary}>
            Track an order
          </Link>
          <Link href="/shop" className={ghost}>
            Back to the store
          </Link>
        </Message>
      )
    return (
      <Message icon={<CloudOff className="h-6 w-6" />} title="Your order is safe" body={`${friendlyMessage(q.error)} Your order ${number} has been placed; we just can't show it right now.`} testId="order-unavailable">
        <MagneticButton type="button" onClick={() => void q.refetch()} disabled={q.isFetching}>
          Try again
        </MagneticButton>
      </Message>
    )
  }
  if (!q.data) return <Skeleton />
  return <Receipt view={q.data} trackHref={trackHref} guest={status === 'signedOut'} customerName={customer?.name} />
}

function Receipt({ view, trackHref, guest, customerName }: { view: TrackingView; trackHref: string; guest: boolean; customerName?: string }) {
  const last = useCheckoutStore((s) => s.lastOrder)
  const mine = last?.number === view.number ? last : null
  const name = firstName({ name: customerName ?? mine?.name ?? view.shipTo.name })
  const register = `/account/register?${new URLSearchParams({ ...(mine?.email ? { email: mine.email } : {}), name: mine?.name ?? view.shipTo.name })}`
  const cancelled = view.status === 'CANCELLED'

  return (
    <div className="mx-auto max-w-[1180px] section-pad pb-28 pt-28 lg:pt-32" data-testid="order-confirmation">
      <header className="rise-in mb-10 text-center sm:mb-14">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-ember/30 bg-ember/10 text-ember-fg shadow-[0_0_60px_-10px_rgba(255,122,26,0.6)]">
          <CheckCircle2 className="h-8 w-8" />
        </span>
        <p className="eyebrow mt-6">Order confirmed</p>
        <h1 className="mt-3 text-[clamp(2.3rem,6vw,4.2rem)] font-medium leading-[1] tracking-[-0.045em]">
          Thank you, <Accent>{name}.</Accent>
        </h1>
        <p className="mt-5 text-[13px] uppercase tracking-[0.18em] text-mist">Your order number</p>
        <p className="mt-1 font-mono text-[clamp(2rem,6vw,3.2rem)] font-medium tracking-tight text-bone" data-testid="order-number">
          {view.number}
        </p>
        <p className="mx-auto mt-4 max-w-md text-[14.5px] leading-relaxed text-mist">
          {mine?.email ? (
            <>
              We&apos;ve emailed your receipt to <span className="text-bone">{mine.email}</span>.
            </>
          ) : (
            'Keep this number handy: you can track your order with it and your mobile number.'
          )}
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
        <div className="min-w-0 space-y-6">
          {!cancelled && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="glass rounded-[22px] p-5" data-testid="cash-due">
                <p className="eyebrow">Pay in cash on delivery</p>
                <p className="mt-2 font-mono text-[28px] font-medium text-bone">{formatPKR(view.total)}</p>
                <p className="mt-1 text-[12.5px] text-mist">Please keep the exact amount ready.</p>
              </div>
              <div className="glass rounded-[22px] p-5" data-testid="delivery-estimate">
                <p className="eyebrow">Arriving</p>
                <p className="mt-2 text-[20px] font-medium leading-tight text-bone">{deliveryWindow(view.placedAt)}</p>
                <p className="mt-1 text-[12.5px] text-mist">Usually 2–4 days anywhere in Pakistan.</p>
              </div>
            </div>
          )}

          <Panel title="What happens next">
            <ol className="space-y-5">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-4">
                  <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-fg/10 bg-gradient-to-br from-graphite to-ink text-ember-fg">
                    <s.icon className="h-[18px] w-[18px]" />
                    <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-ember font-mono text-[10px] font-semibold text-night">{i + 1}</span>
                  </span>
                  <div>
                    <p className="text-[15px] font-medium text-bone">{s.title}</p>
                    <p className="mt-0.5 text-[13.5px] leading-relaxed text-mist">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link href={trackHref} className={primary} data-testid="track-order-link">
                <Truck className="h-4 w-4" /> Track your order
              </Link>
              <Link href="/shop" className={ghost}>
                Continue shopping
              </Link>
            </div>
          </Panel>

          {guest && (
            <section className="relative overflow-hidden rounded-[26px] border border-ember/20 bg-[radial-gradient(ellipse_at_top_right,rgba(255,122,26,0.14),transparent_60%)] p-5 sm:p-7" data-testid="account-nudge">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex gap-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-ember/30 bg-ember/10 text-ember-fg">
                    <UserPlus className="h-[18px] w-[18px]" />
                  </span>
                  <div>
                    <p className="text-[15px] font-medium text-bone">Keep every order in one place</p>
                    <p className="mt-0.5 text-[13.5px] leading-relaxed text-mist">Create an account to track deliveries and start returns without typing your number each time.</p>
                  </div>
                </div>
                <Link href={register} className={`${ghost} shrink-0`} data-testid="create-account-link">
                  Create account
                </Link>
              </div>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-6 lg:sticky lg:top-28">
          <Panel title="Your order">
            <ItemList items={view.items.map((i) => ({ key: i.id, name: i.productName, variant: i.variantName, image: i.image, quantity: i.quantity, unitPrice: i.unitPrice, lineTotal: i.lineTotal }))} />
            <div className="mt-6 border-t border-fg/[0.07] pt-5">
              <Totals subtotal={view.subtotal} discount={view.discount} shippingFee={view.shippingFee} total={view.total} totalLabel={cancelled ? 'Total' : 'To pay on delivery'} />
            </div>
          </Panel>
          <Panel title="Delivering to" icon={<MapPin className="h-[18px] w-[18px]" />} testId="ship-to">
            <p className="text-[15px] text-bone">{view.shipTo.name}</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-mist">
              {view.shipTo.addressHint}
              <br />
              {view.shipTo.city}, {view.shipTo.province}
            </p>
          </Panel>
        </div>
      </div>
    </div>
  )
}

function Message({ icon, title, body, children, testId }: { icon: React.ReactNode; title: string; body: string; children: React.ReactNode; testId: string }) {
  return (
    <div className="mx-auto flex min-h-[80svh] max-w-[600px] flex-col items-center justify-center section-pad pb-20 pt-32 text-center" data-testid={testId} role="status">
      <div className="grid h-16 w-16 place-items-center rounded-full border border-fg/10 text-mist">{icon}</div>
      <h1 className="mt-6 font-serif text-[clamp(2.2rem,5vw,3.2rem)] italic leading-tight">{title}</h1>
      <p className="mt-3 max-w-[440px] leading-relaxed text-mist">{body}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
    </div>
  )
}

function Skeleton() {
  return (
    <div className="mx-auto max-w-[1180px] section-pad pb-28 pt-28 lg:pt-32" aria-busy="true" aria-label="Loading your order">
      <div className="mx-auto mb-12 h-48 w-full max-w-md animate-pulse rounded-3xl bg-fg/[0.04]" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_440px]">
        <div className="h-96 animate-pulse rounded-[26px] bg-fg/[0.04]" />
        <div className="h-80 animate-pulse rounded-[26px] bg-fg/[0.04]" />
      </div>
    </div>
  )
}
