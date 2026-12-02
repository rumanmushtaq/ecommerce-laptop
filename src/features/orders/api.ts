'use client'

import { useQuery } from '@tanstack/react-query'
import { apiFetch, isApiError } from '@/lib/api'
import type { ShopperOrder, TrackingView } from '@/shared'

export const accountOrdersKey = ['account', 'orders'] as const
export const accountOrderKey = (number: string) => ['account', 'orders', number] as const

const retryUnavailable = (count: number, e: unknown) => count < 1 && isApiError(e) && e.unavailable

/** The signed-in shopper's orders, newest first (GET /account/orders). */
export function useAccountOrders(enabled = true) {
  return useQuery({
    queryKey: accountOrdersKey,
    queryFn: ({ signal }) => apiFetch<{ items: ShopperOrder[] }>('/account/orders', { signal }).then((r) => r.items),
    enabled,
    staleTime: 30_000,
    retry: retryUnavailable,
  })
}

/** One of the shopper's own orders as a tracking view (GET /account/orders/:number). */
export function useAccountOrder(number: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: accountOrderKey(number ?? ''),
    queryFn: ({ signal }) => apiFetch<TrackingView>(`/account/orders/${encodeURIComponent(number ?? '')}`, { signal }),
    enabled: enabled && !!number,
    staleTime: 15_000,
    retry: retryUnavailable,
  })
}
