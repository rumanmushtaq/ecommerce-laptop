'use client'

import { ChevronRight, PackageOpen, RotateCw } from 'lucide-react'
import Link from 'next/link'
import { friendlyMessage } from '@/lib/api'
import { formatPKR } from '@/shared'
import { useAccountOrders } from './api'
import { formatDate, StatusBadge, Thumb } from './ui'

/** The signed-in shopper's orders with status badges, each opening /account/orders/NX-…. */
export function MyOrdersList({ limit }: { limit?: number }) {
  const orders = useAccountOrders()

  if (orders.isPending)
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading your orders">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[84px] animate-pulse rounded-2xl bg-fg/[0.04]" />
        ))}
      </div>
    )

  if (orders.isError)
    return (
      <div role="alert" className="rounded-2xl border border-fg/10 bg-fg/[0.03] px-5 py-6 text-center" data-testid="orders-error">
        <p className="text-[14px] text-bone/90">{friendlyMessage(orders.error)}</p>
        <button
          type="button"
          onClick={() => void orders.refetch()}
          className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-ember-fg underline-offset-4 hover:underline"
        >
          <RotateCw className="h-3.5 w-3.5" /> Try again
        </button>
      </div>
    )

  if (orders.data.length === 0)
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-fg/10 px-6 py-12 text-center" data-testid="orders-empty">
        <span className="grid h-14 w-14 place-items-center rounded-2xl border border-fg/10 bg-fg/[0.03] text-mist">
          <PackageOpen className="h-6 w-6" />
        </span>
        <p className="mt-4 text-[15px] font-medium text-bone">Orders you place will show here</p>
        <p className="mt-1 max-w-sm text-sm text-mist">
          Track deliveries and start returns, all from this page. Orders you placed as a guest show up once you verify the
          email you used at checkout.
        </p>
        <Link href="/shop" className="mt-6 text-sm font-medium text-ember-fg underline-offset-4 hover:underline" data-cursor="hover">
          Browse laptops
        </Link>
      </div>
    )

  const shown = limit ? orders.data.slice(0, limit) : orders.data
  return (
    <div>
      <ul className="space-y-2.5" data-testid="orders-list">
        {shown.map((o) => (
          <li key={o.number}>
            <Link
              href={`/account/orders/${encodeURIComponent(o.number)}`}
              className="group flex items-center gap-3.5 rounded-2xl border border-fg/[0.07] bg-fg/[0.02] p-3 transition-colors hover:border-fg/15 hover:bg-fg/[0.04] sm:gap-4 sm:p-3.5"
              data-testid="order-row"
              data-cursor="hover"
            >
              <Thumb src={o.firstItem?.image ?? null} alt={o.firstItem?.productName ?? 'Order'} className="h-14 w-16" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-mono text-[14px] font-medium text-bone" data-testid="order-row-number">
                    {o.number}
                  </span>
                  <StatusBadge status={o.status} />
                </div>
                <p className="mt-1 truncate text-[12.5px] text-mist">
                  {formatDate(o.placedAt)} · {o.firstItem?.productName ?? 'Order'}
                  {o.itemCount > 1 ? ` + ${o.itemCount - 1} more` : ''}
                </p>
              </div>
              <span className="hidden font-mono text-[13.5px] text-bone sm:block">{formatPKR(o.total)}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-mist transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
      {limit && orders.data.length > limit && (
        <Link href="/account/orders" className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-ember-fg underline-offset-4 hover:underline">
          See all {orders.data.length} orders <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  )
}
