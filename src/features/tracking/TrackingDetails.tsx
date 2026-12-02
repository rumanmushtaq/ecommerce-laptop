'use client'

import { Banknote, Check, Copy, MapPin, PackageOpen, RotateCcw, Route, Truck } from 'lucide-react'
import { useState } from 'react'
import { FormAlert } from '@/components/account/fields'
import { MagneticButton } from '@/components/ui/primitives'
import { formatDate, ItemList, Panel, StatusBadge, Totals } from '@/features/orders/ui'
import { formatPKR, RETURN_WINDOW_DAYS, type ReturnStatus, type TrackingView } from '@/shared'
import { ReturnDialog } from './ReturnDialog'
import { Timeline } from './Timeline'

const RETURN_LABELS: Record<ReturnStatus, string> = {
  REQUESTED: 'Requested — we will call you to arrange a pickup',
  APPROVED: 'Approved — pickup on its way',
  REJECTED: 'Not accepted',
  RECEIVED: 'Received — refund being prepared',
  REFUNDED: 'Refunded',
}

const PAYMENT_LINE: Record<TrackingView['paymentStatus'], string> = {
  UNPAID: 'Cash on delivery',
  PAID: 'Paid in cash',
  REFUNDED: 'Refunded',
}

/** Copies the courier's tracking number, with a short "Copied" confirmation that screen readers hear too. */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // Older browsers / denied permission: select the number so it can be copied by hand
      const node = document.querySelector<HTMLElement>('[data-testid="tracking-number"]')
      const range = document.createRange()
      if (node) {
        range.selectNodeContents(node)
        window.getSelection()?.removeAllRanges()
        window.getSelection()?.addRange(range)
      }
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label}
      data-testid="copy-tracking"
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 px-3.5 text-[13px] text-bone/85 transition-colors hover:border-white/20 hover:text-bone"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-ember" /> : <Copy className="h-3.5 w-3.5" />}
      <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  )
}

function StatusHeadline({ view }: { view: TrackingView }) {
  switch (view.status) {
    case 'CANCELLED':
      return <>This order was cancelled. There is nothing to pay.</>
    case 'RETURNED':
      return <>This order was returned and refunded.</>
    case 'DELIVERED':
      return <>Delivered. We hope you love it.</>
    case 'OUT_FOR_DELIVERY':
      return <>The rider is on the way. Keep {formatPKR(view.total)} in cash ready.</>
    case 'SHIPPED':
      return <>On its way with {view.courier ?? 'our courier'}.</>
    default:
      return <>We&apos;re getting your order ready. It usually arrives within 2–4 days.</>
  }
}

interface Props {
  view: TrackingView
  /** Phone the order was looked up with (public tracking); null on the signed-in view */
  phone: string | null
  /** Account phone, offered in the return dialog when `phone` is unknown */
  defaultPhone?: string
}

/** Everything a shopper can see about one order: status, progress, courier, items, totals, address and returns. */
export function TrackingDetails({ view, phone, defaultPhone }: Props) {
  const [returnOpen, setReturnOpen] = useState(false)
  const [returnSent, setReturnSent] = useState(false)
  const toPay = view.paymentStatus === 'UNPAID' && view.status !== 'CANCELLED' && view.status !== 'RETURNED'
  const deliveredAt = view.events.find((e) => e.status === 'DELIVERED')?.at

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]" data-testid="tracking-view">
      <div className="min-w-0 space-y-6">
        <Panel testId="tracking-status">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="eyebrow">Order</p>
              <p className="mt-1 font-mono text-[clamp(1.6rem,4vw,2.2rem)] font-medium tracking-tight text-bone" data-testid="tracking-number-heading">
                {view.number}
              </p>
              <p className="mt-1 text-[13px] text-mist">Placed {formatDate(view.placedAt)}</p>
            </div>
            <StatusBadge status={view.status} className="!px-3.5 !py-1.5 !text-[13px]" />
          </div>
          <p className={`mt-5 text-[15px] leading-relaxed ${view.status === 'CANCELLED' ? 'text-[#ffc2a8]' : 'text-bone/90'}`} data-testid="status-headline">
            <StatusHeadline view={view} />
          </p>
          <div className="mt-7 border-t border-white/[0.07] pt-7">
            <Timeline view={view} />
          </div>
        </Panel>

        {view.courier && view.trackingNumber && (
          <Panel title="Courier" icon={<Truck className="h-[18px] w-[18px]" />} testId="courier">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
              <div className="min-w-0">
                <p className="text-[13px] text-mist" data-testid="courier-name">
                  {view.courier}
                </p>
                <p className="mt-0.5 break-all font-mono text-[16px] tracking-wide text-bone" data-testid="tracking-number">
                  {view.trackingNumber}
                </p>
              </div>
              <CopyButton text={view.trackingNumber} label={`Copy tracking number ${view.trackingNumber}`} />
            </div>
            <p className="mt-3 text-[12.5px] text-mist">Use this number on the {view.courier} website or app for live updates from the rider.</p>
          </Panel>
        )}

        <Panel title="Returns" icon={<RotateCcw className="h-[18px] w-[18px]" />} testId="returns">
          {view.returns.length > 0 && (
            <ul className="mb-5 space-y-2.5">
              {view.returns.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-[13.5px]" data-testid="return-row" data-status={r.status}>
                  <span className="text-bone">{RETURN_LABELS[r.status]}</span>
                  <span className="font-mono text-[12px] text-mist">
                    {formatDate(r.createdAt)}
                    {r.refundAmount > 0 && ` · ${formatPKR(r.refundAmount)}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <FormAlert tone="success" testId="return-sent" message={returnSent ? "Return requested. We'll call you within one working day to arrange a free pickup." : undefined} />
          {view.canRequestReturn ? (
            <div className={returnSent ? 'mt-4' : ''}>
              <p className="text-[13.5px] leading-relaxed text-mist">
                Something not right? You can return items within {RETURN_WINDOW_DAYS} days of delivery
                {deliveredAt ? ` (delivered ${formatDate(deliveredAt)})` : ''}.
              </p>
              <MagneticButton type="button" variant="ghost" className="mt-4" onClick={() => setReturnOpen(true)} data-testid="request-return">
                <RotateCcw className="h-4 w-4" /> Request a return
              </MagneticButton>
            </div>
          ) : (
            !returnSent && (
              <p className="text-[13.5px] leading-relaxed text-mist" data-testid="returns-note">
                {view.status === 'DELIVERED'
                  ? view.returns.length
                    ? 'Everything returnable on this order is already covered by a return.'
                    : `The ${RETURN_WINDOW_DAYS}-day return window for this order has closed. Your 2-year warranty still applies.`
                  : view.status === 'CANCELLED'
                    ? 'Cancelled orders have nothing to return.'
                    : view.status === 'RETURNED'
                      ? 'This order has been returned.'
                      : `Once your order is delivered you'll have ${RETURN_WINDOW_DAYS} days to return it, free of charge.`}
              </p>
            )
          )}
        </Panel>
      </div>

      <div className="min-w-0 space-y-6 lg:sticky lg:top-28">
        <Panel title="Items" icon={<PackageOpen className="h-[18px] w-[18px]" />} testId="tracking-items">
          <ItemList
            items={view.items.map((i) => ({ key: i.id, name: i.productName, variant: i.variantName, image: i.image, quantity: i.quantity, unitPrice: i.unitPrice, lineTotal: i.lineTotal }))}
          />
          <div className="mt-6 border-t border-white/[0.07] pt-5">
            <Totals subtotal={view.subtotal} discount={view.discount} shippingFee={view.shippingFee} total={view.total} totalLabel={toPay ? 'To pay on delivery' : 'Total'} />
          </div>
          <p className="mt-4 flex items-center gap-2 text-[12.5px] text-mist" data-testid="payment-status">
            <Banknote className="h-3.5 w-3.5 text-ember" /> {PAYMENT_LINE[view.paymentStatus]}
          </p>
        </Panel>

        <Panel title="Delivering to" icon={<MapPin className="h-[18px] w-[18px]" />} testId="ship-to">
          <p className="text-[15px] text-bone">{view.shipTo.name}</p>
          <p className="mt-1 text-[13.5px] leading-relaxed text-mist">
            {view.shipTo.addressHint}
            <br />
            {view.shipTo.city}, {view.shipTo.province}
          </p>
          <p className="mt-3 flex items-center gap-2 text-[12px] text-mist/80">
            <Route className="h-3.5 w-3.5" /> Part of the address is hidden to keep it private.
          </p>
        </Panel>
      </div>

      <ReturnDialog
        open={returnOpen}
        view={view}
        phone={phone}
        defaultPhone={defaultPhone}
        onClose={() => setReturnOpen(false)}
        onDone={() => {
          setReturnOpen(false)
          setReturnSent(true)
        }}
      />
    </div>
  )
}
