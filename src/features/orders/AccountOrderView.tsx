'use client'

import { ArrowLeft, CloudOff, SearchX } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { MagneticButton } from '@/components/ui/primitives'
import { TrackingDetails } from '@/features/tracking/TrackingDetails'
import { friendlyMessage, isApiError } from '@/lib/api'
import { useAccountOrder } from './api'
import { useRequireShopper } from './useSignedIn'

/** /account/orders/NX-… — the same tracking view as /track, for the signed-in owner of the order. */
export function AccountOrderView({ number }: { number: string }) {
  const { status, customer } = useRequireShopper(`/account/orders/${number}`)
  const order = useAccountOrder(number, status === 'signedIn')

  let body: ReactNode
  if (order.isError) {
    const missing = isApiError(order.error) && order.error.status === 404
    body = (
      <div className="glass mx-auto max-w-[520px] rounded-[28px] p-8 text-center" data-testid={missing ? 'account-order-not-found' : 'account-order-unavailable'} role="status">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-fg/10 bg-fg/[0.04] text-bone/80">
          {missing ? <SearchX className="h-6 w-6" /> : <CloudOff className="h-6 w-6" />}
        </span>
        <h1 className="mt-5 text-[1.6rem] font-medium tracking-tight">{missing ? 'Order not found' : 'Taking a breather'}</h1>
        <p className="mt-2 text-[14.5px] leading-relaxed text-mist">
          {missing ? `We couldn't find ${number} on your account.` : friendlyMessage(order.error)}
        </p>
        {!missing && (
          <MagneticButton type="button" className="mt-6" onClick={() => void order.refetch()} disabled={order.isFetching}>
            Try again
          </MagneticButton>
        )}
      </div>
    )
  } else if (!order.data) {
    body = (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_460px]" aria-busy="true" aria-label="Loading your order">
        <div className="h-[30rem] animate-pulse rounded-[26px] bg-fg/[0.04]" />
        <div className="h-80 animate-pulse rounded-[26px] bg-fg/[0.04]" />
      </div>
    )
  } else {
    body = <TrackingDetails view={order.data} phone={null} defaultPhone={customer?.phone} />
  }

  return (
    <div className="mx-auto w-full max-w-[1180px] self-start">
      <Link href="/account" className="mb-6 inline-flex items-center gap-2 text-sm text-mist hover:text-bone pointer-coarse:min-h-10">
        <ArrowLeft className="h-4 w-4" /> My orders
      </Link>
      {body}
    </div>
  )
}
