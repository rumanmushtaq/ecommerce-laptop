'use client'

import { Package } from 'lucide-react'
import type { ReactNode } from 'react'
import { LazyImage } from '@/components/ui/LazyImage'
import { formatPKR, ORDER_STATUS_LABELS, type OrderStatus } from '@/shared'

const TONES: Record<OrderStatus, string> = {
  PENDING: 'border-white/12 bg-white/[0.05] text-bone/85',
  CONFIRMED: 'border-white/12 bg-white/[0.05] text-bone/85',
  PACKED: 'border-ember/25 bg-ember/[0.08] text-ember-soft',
  SHIPPED: 'border-ember/35 bg-ember/[0.12] text-ember',
  OUT_FOR_DELIVERY: 'border-ember/45 bg-ember/[0.16] text-ember',
  DELIVERED: 'border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-300',
  CANCELLED: 'border-[#ff7a59]/35 bg-[#ff7a59]/[0.08] text-[#ffb59c]',
  RETURNED: 'border-white/15 bg-white/[0.04] text-mist',
}

export function StatusBadge({ status, className = '' }: { status: OrderStatus; className?: string }) {
  return (
    <span
      data-testid="status-badge"
      data-status={status}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-medium ${TONES[status]} ${className}`}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {ORDER_STATUS_LABELS[status]}
    </span>
  )
}

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const timeFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })

export const formatDate = (iso: string) => dateFmt.format(new Date(iso))
export const formatDay = (d: Date) => dayFmt.format(d)
export const formatDateTime = (iso: string) => timeFmt.format(new Date(iso))

/** "Thu 4 Dec – Sat 6 Dec": cash-on-delivery orders arrive 2–4 days after they're placed. */
export function deliveryWindow(placedAt: string) {
  const start = new Date(placedAt)
  const from = new Date(start)
  from.setDate(start.getDate() + 2)
  const to = new Date(start)
  to.setDate(start.getDate() + 4)
  return `${formatDay(from)} – ${formatDay(to)}`
}

export function Thumb({ src, alt, className = 'h-16 w-20' }: { src: string | null; alt: string; className?: string }) {
  return (
    <span className={`relative block shrink-0 overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.03] ${className}`}>
      {src ? (
        <LazyImage src={src} alt={alt} className="absolute inset-0" imgClassName="h-full w-full object-contain p-1.5" sizes="120px" />
      ) : (
        <span className="grid h-full w-full place-items-center text-mist">
          <Package className="h-5 w-5" />
        </span>
      )}
    </span>
  )
}

export interface ItemRow {
  key: string
  name: string
  variant: string
  image: string | null
  quantity: number
  unitPrice: number
  lineTotal: number
  note?: ReactNode
}

/** Product rows for summaries, receipts and tracking. */
export function ItemList({ items, testId = 'order-item' }: { items: ItemRow[]; testId?: string }) {
  return (
    <ul className="divide-y divide-white/[0.06]">
      {items.map((i) => (
        <li key={i.key} className="flex gap-3.5 py-3.5 first:pt-0 last:pb-0" data-testid={testId}>
          <Thumb src={i.image} alt={i.name} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-medium text-bone" data-testid={`${testId}-name`}>
              {i.name}
            </p>
            <p className="truncate text-[12.5px] text-mist">{i.variant}</p>
            <p className="mt-1 font-mono text-[12px] text-mist" data-testid={`${testId}-qty`}>
              {i.quantity} × {formatPKR(i.unitPrice)}
            </p>
            {i.note}
          </div>
          <p className="shrink-0 font-mono text-[13.5px] text-bone" data-testid={`${testId}-total`}>
            {formatPKR(i.lineTotal)}
          </p>
        </li>
      ))}
    </ul>
  )
}

export function TotalRow({ label, value, testId, strong, muted }: { label: ReactNode; value: ReactNode; testId?: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? 'pt-1 text-[17px] font-medium text-bone' : 'text-[13.5px] text-mist'}`}>
      <dt>{label}</dt>
      <dd className={`font-mono ${strong ? 'text-[19px] text-bone' : muted ? 'text-mist' : 'text-bone/90'}`} data-testid={testId}>
        {value}
      </dd>
    </div>
  )
}

export function Totals({ subtotal, discount, shippingFee, total, totalLabel = 'Total', code }: { subtotal: number; discount: number; shippingFee: number; total: number; totalLabel?: string; code?: string | null }) {
  return (
    <dl className="space-y-2.5">
      <TotalRow label="Subtotal" value={formatPKR(subtotal)} testId="totals-subtotal" />
      {discount > 0 && <TotalRow label={code ? `Discount (${code})` : 'Discount'} value={`−${formatPKR(discount)}`} testId="totals-discount" />}
      <TotalRow label="Delivery" value={shippingFee === 0 ? 'Free' : formatPKR(shippingFee)} testId="totals-shipping" />
      <div className="my-1 h-px bg-white/[0.07]" />
      <TotalRow label={totalLabel} value={formatPKR(total)} testId="totals-total" strong />
    </dl>
  )
}

/** Card frame used across checkout, confirmation and tracking. */
export function Panel({ title, icon, children, className = '', action, testId }: { title?: ReactNode; icon?: ReactNode; children: ReactNode; className?: string; action?: ReactNode; testId?: string }) {
  return (
    <section className={`glass relative overflow-hidden rounded-[26px] p-5 sm:p-7 ${className}`} data-testid={testId}>
      <div aria-hidden className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-ember/35 to-transparent" />
      {(title || action) && (
        <div className="mb-5 flex items-center justify-between gap-3">
          {title && (
            <h2 className="flex items-center gap-3 text-[17px] font-medium tracking-tight">
              {icon && <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-gradient-to-br from-graphite to-ink text-ember">{icon}</span>}
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}
