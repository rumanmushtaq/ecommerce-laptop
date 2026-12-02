'use client'

import { AlertCircle, Loader2, Pencil, RotateCw, Tag, Truck, X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Control } from 'react-hook-form'
import type { z } from 'zod'
import { TextField } from '@/components/account/fields'
import type { BagLine } from '@/features/bag'
import { ItemList, Panel, TotalRow } from '@/features/orders/ui'
import { useStore } from '@/lib/store'
import { formatPKR, type checkoutSchema, type CheckoutQuote } from '@/shared'

type In = z.input<typeof checkoutSchema>
type Out = z.output<typeof checkoutSchema>

interface Props {
  quote: CheckoutQuote | undefined
  quoteLoading: boolean
  quoteError: string | null
  onRetry: () => void
  bagLines: BagLine[]
  stockNotes: Record<string, string>
  control: Control<In, unknown, Out>
  appliedPromo: string | null
  applyingPromo: boolean
  onApplyPromo: () => void
  onRemovePromo: () => void
  children: ReactNode
}

/** Right column of checkout: the server-priced lines, promo code, delivery, total, and the place-order footer. */
export function OrderSummary({ quote, quoteLoading, quoteError, onRetry, bagLines, stockNotes, control, appliedPromo, applyingPromo, onApplyPromo, onRemovePromo, children }: Props) {
  const { open } = useStore()
  const count = bagLines.reduce((n, l) => n + l.quantity, 0)

  // Server lines once priced; the bag's own snapshot until then
  const items = quote
    ? quote.lines.map((l) => ({ key: l.variantId, name: l.productName, variant: l.variantName, image: l.image, quantity: l.quantity, unitPrice: l.price, lineTotal: l.lineTotal }))
    : bagLines.map((l) => ({ key: l.variantId, name: l.productName, variant: l.variantName, image: l.image, quantity: l.quantity, unitPrice: l.price, lineTotal: l.price * l.quantity }))

  return (
    <Panel
      title={`Your order (${count})`}
      testId="checkout-summary"
      action={
        <button
          type="button"
          onClick={() => open('cart')}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 px-3.5 text-[13px] text-bone/80 transition-colors hover:border-white/20 hover:text-bone"
          data-cursor="hover"
        >
          <Pencil className="h-3.5 w-3.5" /> Edit bag
        </button>
      }
    >
      <div aria-busy={quoteLoading} className={`transition-opacity duration-300 ${quoteLoading ? 'opacity-60' : ''}`}>
        <ItemList
          testId="summary-line"
          items={items.map((i) => ({
            ...i,
            note: stockNotes[i.key] ? (
              <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-[#ff9a6b]" data-testid="summary-line-note">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {stockNotes[i.key]}
              </p>
            ) : undefined,
          }))}
        />
      </div>

      <div className="mt-6 border-t border-white/[0.07] pt-5">
        {appliedPromo && quote?.promo ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-ember/25 bg-ember/[0.07] px-4 py-3" data-testid="promo-applied">
            <span className="flex min-w-0 items-center gap-2.5 text-[13.5px]">
              <Tag className="h-4 w-4 shrink-0 text-ember" />
              <span className="min-w-0">
                <span className="font-mono font-medium text-bone">{quote.promo.code}</span>
                <span className="block truncate text-[12px] text-mist">{quote.promo.description}</span>
              </span>
            </span>
            <button
              type="button"
              onClick={onRemovePromo}
              aria-label={`Remove promo code ${quote.promo.code}`}
              className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-[12.5px] text-bone/80 transition-colors hover:bg-white/[0.06] hover:text-bone"
            >
              <X className="h-3.5 w-3.5" /> Remove
            </button>
          </div>
        ) : (
          <div
            className="flex items-start gap-2"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
                e.preventDefault()
                onApplyPromo()
              }
            }}
          >
            <div className="min-w-0 flex-1">
              <TextField control={control} name="promoCode" label="Promo code" placeholder="e.g. NIGHT10" autoComplete="off" />
            </div>
            <button
              type="button"
              onClick={onApplyPromo}
              disabled={applyingPromo}
              className="mt-[29px] inline-flex h-12 shrink-0 items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.05] px-4 text-[14px] font-medium text-bone transition-colors hover:bg-white/10 disabled:opacity-60"
              data-cursor="hover"
            >
              {applyingPromo && <Loader2 className="h-4 w-4 animate-spin" />}
              Apply
            </button>
          </div>
        )}
      </div>

      <div className="mt-6 border-t border-white/[0.07] pt-5">
        {quoteError ? (
          <div role="alert" data-testid="quote-error" className="rounded-2xl border border-[#ff7a59]/25 bg-[#ff7a59]/[0.07] p-4 text-[13.5px] text-[#ffc2a8]">
            <p>We couldn&apos;t confirm today&apos;s prices. {quoteError}</p>
            <button type="button" onClick={onRetry} className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-bone underline-offset-4 hover:underline">
              <RotateCw className="h-3.5 w-3.5" /> Try again
            </button>
          </div>
        ) : quote ? (
          <dl className={`space-y-2.5 transition-opacity duration-300 ${quoteLoading ? 'opacity-60' : ''}`}>
            <TotalRow label="Subtotal" value={formatPKR(quote.subtotal)} testId="summary-subtotal" />
            {quote.discount > 0 && <TotalRow label={quote.promo ? `Discount (${quote.promo.code})` : 'Discount'} value={`−${formatPKR(quote.discount)}`} testId="summary-discount" />}
            <TotalRow label="Delivery" value={quote.shippingFee === 0 ? 'Free' : formatPKR(quote.shippingFee)} testId="summary-shipping" />
            {quote.freeShippingGap > 0 && (
              <p className="flex items-center gap-2 rounded-xl bg-white/[0.03] px-3 py-2 text-[12.5px] text-mist" data-testid="free-delivery-hint">
                <Truck className="h-3.5 w-3.5 shrink-0 text-ember" />
                Add {formatPKR(quote.freeShippingGap)} more for free delivery.
              </p>
            )}
            <div className="my-1 h-px bg-white/[0.07]" />
            <TotalRow label="Pay on delivery" value={formatPKR(quote.total)} testId="summary-total" strong />
          </dl>
        ) : (
          <div className="space-y-3" aria-label="Confirming prices">
            <div className="h-4 w-full animate-pulse rounded bg-white/[0.05]" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-white/[0.05]" />
            <div className="h-6 w-full animate-pulse rounded bg-white/[0.06]" />
          </div>
        )}
      </div>

      <div className="mt-6 space-y-4">{children}</div>
    </Panel>
  )
}
