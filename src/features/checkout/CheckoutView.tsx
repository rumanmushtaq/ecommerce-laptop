'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Banknote, ChevronRight, Loader2, Lock, MapPin, ShieldCheck, ShoppingBag, Truck, User } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm, type Path } from 'react-hook-form'
import type { z } from 'zod'
import { Accent } from '@/components/account/AuthScreen'
import { FormAlert, TextField } from '@/components/account/fields'
import { MagneticButton } from '@/components/ui/primitives'
import { MAX_PER_LINE, useBag } from '@/features/bag'
import { useAccountOrder, useAccountOrders } from '@/features/orders/api'
import { Panel } from '@/features/orders/ui'
import { friendlyMessage, isApiError } from '@/lib/api'
import { applyServerError } from '@/lib/forms'
import { phoneFragment } from '@/lib/link-phone'
import { formatPhone, useMe, useSessionCustomer } from '@/lib/session'
import { checkoutSchema, formatPKR, PROVINCES } from '@/shared'
import { quoteFromError, quoteKey, useApplyPromo, useCheckoutQuote, usePlaceOrder } from './api'
import { SelectField, TextAreaField } from './fields'
import { OrderSummary } from './OrderSummary'
import { syncBagWithQuote, useBagHydrated, useCheckoutStore } from './store'

type In = z.input<typeof checkoutSchema>
type Out = z.output<typeof checkoutSchema>

const FORM_FIELDS = ['name', 'phone', 'email', 'address', 'city', 'province', 'postalCode', 'note', 'promoCode'] as const satisfies readonly Path<In>[]
const PROVINCE_OPTIONS = PROVINCES.map((p) => ({ value: p, label: p }))

export function CheckoutView() {
  const router = useRouter()
  const qc = useQueryClient()
  const hydrated = useBagHydrated()
  const bagLines = useBag((s) => s.lines)
  const lines = useMemo(() => bagLines.map((l) => ({ variantId: l.variantId, quantity: Math.min(MAX_PER_LINE, Math.max(1, l.quantity)) })), [bagLines])

  // The promo code the summary is priced with (the field holds what the shopper is typing)
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null)
  const quote = useCheckoutQuote(lines, appliedPromo)
  const applyPromoMutation = useApplyPromo()
  const place = usePlaceOrder()
  const setLastOrder = useCheckoutStore((s) => s.setLastOrder)

  useMe()
  const { customer, status } = useSessionCustomer()
  const signedIn = status === 'signedIn' && !!customer

  /** Per-variant stock notes after an OUT_OF_STOCK answer. */
  const [stockNotes, setStockNotes] = useState<Record<string, string>>({})
  const [priceChange, setPriceChange] = useState<{ from: number; to: number } | null>(null)
  const [placed, setPlaced] = useState(false)
  const submitting = useRef(false)

  const { control, handleSubmit, setError, clearErrors, setValue, getValues, formState } = useForm<In, unknown, Out>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: { name: '', phone: '', email: '', address: '', city: '', province: undefined, postalCode: '', note: '', promoCode: '', lines: [], expectedTotal: 0 },
    shouldFocusError: true,
  })

  // The bag and the server's total travel with the form, so the shared schema checks the whole order
  useEffect(() => setValue('lines', lines), [lines, setValue])
  useEffect(() => {
    if (quote.data && !quote.isPlaceholderData) setValue('expectedTotal', quote.data.total)
  }, [quote.data, quote.isPlaceholderData, setValue])

  // Signed-in shoppers: name, phone and email from the account; city and province from their last order
  useEffect(() => {
    if (!customer) return
    const fill = (k: 'name' | 'phone' | 'email', v: string) => {
      if (!getValues(k)) setValue(k, v)
    }
    fill('name', customer.name)
    fill('phone', formatPhone(customer.phone))
    fill('email', customer.email)
  }, [customer, getValues, setValue])
  const myOrders = useAccountOrders(signedIn)
  const lastOrder = useAccountOrder(myOrders.data?.[0]?.number, signedIn)
  useEffect(() => {
    const ship = lastOrder.data?.shipTo
    if (!ship) return
    if (!getValues('city')) setValue('city', ship.city)
    if (!getValues('province') && (PROVINCES as readonly string[]).includes(ship.province)) setValue('province', ship.province as In['province'])
  }, [lastOrder.data, getValues, setValue])

  // The API cuts quote lines to what's in stock and leaves sold-out ones out: bring the bag in line and say so
  const [adjusted, setAdjusted] = useState<string | null>(null)
  const freshQuote = quote.isPlaceholderData ? undefined : quote.data
  useEffect(() => {
    if (!freshQuote) return
    const byId = new Map(freshQuote.lines.map((l) => [l.variantId, l.quantity]))
    const current = useBag.getState().lines
    const removed = current.filter((l) => !byId.has(l.variantId)).map((l) => l.productName)
    const reduced = current.filter((l) => (byId.get(l.variantId) ?? Infinity) < l.quantity).map((l) => l.productName)
    if (!removed.length && !reduced.length) return
    syncBagWithQuote(freshQuote)
    const parts = [
      removed.length ? `${removed.join(' and ')} ${removed.length === 1 ? 'is' : 'are'} sold out and left your bag.` : '',
      reduced.length ? `Only a few of ${reduced.join(' and ')} are left, so we lowered the quantity.` : '',
    ]
    setAdjusted(parts.filter(Boolean).join(' '))
  }, [freshQuote])

  // A promo that stops qualifying (bag changed under its minimum) falls back to the plain price, with the reason
  const quoteError = quote.error
  useEffect(() => {
    if (appliedPromo && isApiError(quoteError) && quoteError.code === 'INVALID_PROMO') {
      setAppliedPromo(null)
      setError('promoCode', { type: 'server', message: quoteError.fields?.promoCode ?? quoteError.message })
    }
  }, [quoteError, appliedPromo, setError])

  const applyPromo = async () => {
    clearErrors('promoCode')
    const code = (getValues('promoCode') ?? '').trim().toUpperCase()
    if (!code) {
      setError('promoCode', { type: 'manual', message: 'Enter a promo code' }, { shouldFocus: true })
      return
    }
    try {
      await applyPromoMutation.mutateAsync({ lines, code })
      setValue('promoCode', code)
      setAppliedPromo(code)
    } catch (e) {
      if (isApiError(e) && (e.code === 'INVALID_PROMO' || e.fields?.promoCode)) applyServerError(e, setError, ['promoCode'], { INVALID_PROMO: 'promoCode' })
      else setError('promoCode', { type: 'server', message: friendlyMessage(e) })
    }
  }
  const removePromo = () => {
    setAppliedPromo(null)
    setValue('promoCode', '')
    clearErrors('promoCode')
  }

  const quoteReady = !!quote.data && !quote.isPlaceholderData && !quote.isError
  const pending = place.isPending || placed

  const onSubmit = handleSubmit(async (values) => {
    // One order per click, however fast the clicks come
    if (submitting.current || !quoteReady) return
    if (values.promoCode && values.promoCode !== appliedPromo) {
      setError('promoCode', { type: 'manual', message: 'Tap Apply to use this code, or clear it' }, { shouldFocus: true })
      return
    }
    submitting.current = true
    setStockNotes({})
    setPriceChange(null)
    try {
      const result = await place.mutateAsync({ ...values, promoCode: appliedPromo ?? undefined })
      setPlaced(true)
      setLastOrder({ number: result.number, name: values.name, email: values.email ?? customer?.email ?? null })
      useBag.getState().clear()
      void qc.invalidateQueries({ queryKey: ['account', 'orders'] })
      router.replace(`/order/${encodeURIComponent(result.number)}${phoneFragment(values.phone)}`)
    } catch (e) {
      submitting.current = false
      onPlaceError(e, values)
    }
  })

  function onPlaceError(e: unknown, values: Out) {
    const fresh = quoteFromError(e)
    const code = isApiError(e) ? e.code : null

    if (code === 'OUT_OF_STOCK') {
      const notes: Record<string, string> = {}
      const removed: string[] = []
      const before = new Map(useBag.getState().lines.map((l) => [l.variantId, l.productName]))
      for (const [key, message] of Object.entries((e as { fields?: Record<string, string> }).fields ?? {})) {
        const m = /^lines\.(\d+)\.quantity$/.exec(key)
        const line = m ? values.lines[Number(m[1])] : undefined
        if (!line) continue
        notes[line.variantId] = message
        setError(key as Path<In>, { type: 'server', message })
        const left = fresh?.lines.find((q) => q.variantId === line.variantId)
        if (fresh && (!left || left.quantity <= 0)) removed.push(before.get(line.variantId) ?? 'An item')
      }
      setStockNotes(notes)
      if (fresh) syncBagWithQuote(fresh)
      const gone = removed.length ? ` ${removed.join(' and ')} sold out and ${removed.length === 1 ? 'was' : 'were'} removed.` : ''
      setError('root.server', {
        type: 'server',
        message: `Some items sold out while you were checking out.${gone} We've updated your bag — check your order and place it again.`,
      })
      return
    }

    if (code === 'PRICE_CHANGED' && fresh) {
      syncBagWithQuote(fresh)
      const freshLines = fresh.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity }))
      qc.setQueryData(quoteKey(freshLines, appliedPromo), fresh)
      setValue('expectedTotal', fresh.total)
      setPriceChange({ from: values.expectedTotal, to: fresh.total })
      return
    }

    if (code === 'INVALID_PROMO') {
      setAppliedPromo(null)
      setError('promoCode', { type: 'server', message: (e as { fields?: Record<string, string> }).fields?.promoCode ?? (e as Error).message }, { shouldFocus: true })
      setError('root.server', { type: 'server', message: 'Your promo code can no longer be used, so we removed it. Check the new total and place your order again.' })
      return
    }

    applyServerError(e, setError, [...FORM_FIELDS, ...values.lines.map((_, i) => `lines.${i}.quantity` as const)])
  }

  /* --------------------------------- states -------------------------------- */

  if (!hydrated) return <CheckoutSkeleton />
  if (placed) return <Placing />
  if (bagLines.length === 0) return <EmptyBag />

  const rootError = formState.errors.root?.server?.message ?? formState.errors.lines?.message ?? formState.errors.lines?.root?.message

  return (
    <div className="mx-auto max-w-[1280px] section-pad pb-28 pt-28 lg:pt-32">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 text-xs text-mist">
        <Link href="/shop" className="hover:text-bone">
          Shop
        </Link>
        <ChevronRight className="h-3 w-3" />
        <span className="text-bone/70" aria-current="page">
          Checkout
        </span>
      </nav>
      <header className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="rise-in">
          <p className="eyebrow mb-4 flex items-center gap-3">
            <span className="h-px w-8 bg-ember" />
            Secure checkout
          </p>
          <h1 className="text-[clamp(2.2rem,5vw,3.6rem)] font-medium leading-[1] tracking-[-0.045em]">
            Almost <Accent>yours.</Accent>
          </h1>
        </div>
        <p className="flex max-w-sm items-center gap-2 text-[13px] text-mist">
          <ShieldCheck className="h-4 w-4 shrink-0 text-ember-fg" />
          Nothing is charged now. You pay the rider in cash when it arrives.
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:gap-10">
        <form id="checkout-form" onSubmit={onSubmit} noValidate aria-label="Checkout" className="min-w-0 space-y-6">
          <Panel title="Contact" icon={<User className="h-[18px] w-[18px]" />}>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <TextField control={control} name="name" label="Full name" autoComplete="name" placeholder="Ayesha Khan" />
              </div>
              <TextField control={control} name="phone" label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" hint="The rider calls this number before delivery." />
              <TextField
                control={control}
                name="email"
                label={signedIn ? 'Email' : 'Email for your receipt'}
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                aside={<span className="text-[11px] text-mist/70">Optional</span>}
                hint={signedIn ? 'Your receipt and tracking link go here.' : 'We send your receipt and tracking link here. Recommended.'}
              />
            </div>
          </Panel>

          <Panel title="Delivery address" icon={<MapPin className="h-[18px] w-[18px]" />}>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <TextField control={control} name="address" label="Address" autoComplete="street-address" placeholder="House 12, Street 4, Block B, DHA Phase 5" hint="House, street and area, so the rider finds you first time." />
              </div>
              <TextField control={control} name="city" label="City" autoComplete="address-level2" placeholder="Lahore" />
              <SelectField control={control} name="province" label="Province" autoComplete="address-level1" options={PROVINCE_OPTIONS} placeholder="Choose province" />
              <TextField control={control} name="postalCode" label="Postal code" inputMode="numeric" autoComplete="postal-code" placeholder="54000" aside={<span className="text-[11px] text-mist/70">Optional</span>} />
              <div className="sm:col-span-2">
                <TextAreaField control={control} name="note" label="Delivery note" placeholder="Gate code, nearby landmark, best time to call…" maxLength={500} rows={2} />
              </div>
            </div>
          </Panel>

          <Panel title="Payment" icon={<Banknote className="h-[18px] w-[18px]" />} testId="payment-cod">
            <div className="flex gap-4 rounded-2xl border border-ember/30 bg-ember/[0.06] p-4 sm:p-5" role="radiogroup" aria-label="Payment method">
              <span role="radio" aria-checked="true" aria-label="Cash on delivery" className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-ember">
                <span className="h-2 w-2 rounded-full bg-ember" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-medium text-bone">Cash on delivery</p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-mist">
                  Pay the rider in cash when your order arrives. Please keep the exact amount ready. Open the box and check your machine in front of the rider.
                </p>
              </div>
            </div>
            <p className="mt-3 flex items-center gap-2 text-[12.5px] text-mist">
              <Lock className="h-3.5 w-3.5" /> Card and online payments are coming soon.
            </p>
          </Panel>
        </form>

        <div className="min-w-0 lg:sticky lg:top-28">
          <OrderSummary
            quote={quote.data}
            quoteLoading={quote.isPending || (quote.isFetching && quote.isPlaceholderData)}
            quoteError={quote.isError && !(isApiError(quote.error) && quote.error.code === 'INVALID_PROMO') ? friendlyMessage(quote.error) : null}
            onRetry={() => void quote.refetch()}
            bagLines={bagLines}
            stockNotes={stockNotes}
            control={control}
            appliedPromo={appliedPromo}
            applyingPromo={applyPromoMutation.isPending}
            onApplyPromo={applyPromo}
            onRemovePromo={removePromo}
          >
            {priceChange && (
              <div role="alert" data-testid="price-changed" className="rounded-2xl border border-ember/30 bg-ember/[0.07] p-4 text-[13.5px] leading-relaxed text-bone">
                <p className="font-medium">Prices changed while you were checking out.</p>
                <p className="mt-1 text-bone/80">
                  Your new total is <span className="font-mono text-bone">{formatPKR(priceChange.to)}</span> (was <span className="font-mono">{formatPKR(priceChange.from)}</span>). Place the order at the new total?
                </p>
              </div>
            )}
            <FormAlert tone="info" message={adjusted ?? undefined} testId="bag-adjusted" />
            <FormAlert message={rootError} testId="checkout-error" />
            <MagneticButton
              type="submit"
              form="checkout-form"
              size="lg"
              disabled={pending || !quoteReady}
              aria-busy={pending}
              data-testid="place-order"
              className="w-full"
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              {pending
                ? 'Placing your order…'
                : priceChange
                  ? `Place order at ${formatPKR(priceChange.to)}`
                  : quote.data && quoteReady
                    ? `Place order · ${formatPKR(quote.data.total)}`
                    : 'Place order'}
            </MagneticButton>
            <p className="flex items-center justify-center gap-2 text-center text-[11.5px] text-mist max-sm:text-xs">
              <Truck className="h-3.5 w-3.5" /> Delivered in 2–4 days · 30-day returns · 2-year warranty
            </p>
          </OrderSummary>
        </div>
      </div>
    </div>
  )
}

function Centered({ children, testId }: { children: React.ReactNode; testId: string }) {
  return (
    <div className="mx-auto flex min-h-[80svh] max-w-[560px] flex-col items-center justify-center section-pad pb-20 pt-32 text-center" data-testid={testId}>
      {children}
    </div>
  )
}

function EmptyBag() {
  return (
    <Centered testId="checkout-empty">
      <span className="grid h-16 w-16 place-items-center rounded-full border border-fg/10 text-mist">
        <ShoppingBag className="h-6 w-6" />
      </span>
      <h1 className="mt-6 font-serif text-[clamp(2.2rem,5vw,3.2rem)] italic leading-tight">Your bag is empty</h1>
      <p className="mt-3 max-w-[420px] leading-relaxed text-mist">Add a machine you love and come back here to check out. Delivery anywhere in Pakistan, cash on delivery.</p>
      <Link href="/shop" className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-ember px-6 text-sm font-medium text-night transition-colors hover:bg-ember-hi">
        Browse the store
      </Link>
    </Centered>
  )
}

function Placing() {
  return (
    <Centered testId="checkout-placing">
      <Loader2 className="h-8 w-8 animate-spin text-ember-fg" />
      <p className="mt-5 text-[15px] text-bone">Order placed. Opening your receipt…</p>
    </Centered>
  )
}

function CheckoutSkeleton() {
  return (
    <div className="mx-auto max-w-[1280px] section-pad pb-28 pt-28 lg:pt-32" aria-busy="true" aria-label="Loading checkout">
      <div className="mb-10 h-20 w-72 animate-pulse rounded-3xl bg-fg/[0.04]" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-10">
        <div className="space-y-6">
          <div className="h-64 animate-pulse rounded-[26px] bg-fg/[0.04]" />
          <div className="h-80 animate-pulse rounded-[26px] bg-fg/[0.04]" />
        </div>
        <div className="h-[28rem] animate-pulse rounded-[26px] bg-fg/[0.04]" />
      </div>
    </div>
  )
}
