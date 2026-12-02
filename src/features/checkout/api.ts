'use client'

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, isApiError, type ApiError } from '@/lib/api'
import type { z } from 'zod'
import type { checkoutSchema, CheckoutQuote, CheckoutResult } from '@/shared'

export type QuoteLine = { variantId: string; quantity: number }

export const quoteKey = (lines: QuoteLine[], promoCode: string | null) => ['checkout', 'quote', lines, promoCode ?? ''] as const

const fetchQuote = (lines: QuoteLine[], promoCode: string | null, signal?: AbortSignal) =>
  apiFetch<CheckoutQuote>('/checkout/quote', { method: 'POST', body: { lines, ...(promoCode ? { promoCode } : {}) }, signal })

/** Only an unreachable API is worth retrying; a 400 or 409 is a real answer. */
const retryUnavailable = (count: number, e: unknown) => count < 2 && isApiError(e) && e.unavailable

/**
 * The server's price for the bag (POST /checkout/quote): prices, discount, shipping and total all come from the API.
 * Re-runs whenever the lines or the applied promo change, keeping the last answer on screen meanwhile.
 */
export function useCheckoutQuote(lines: QuoteLine[], promoCode: string | null) {
  return useQuery({
    queryKey: quoteKey(lines, promoCode),
    queryFn: ({ signal }) => fetchQuote(lines, promoCode, signal),
    enabled: lines.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: retryUnavailable,
  })
}

/** "Apply" on the promo field: asks for a quote with the code and caches it for the main quote query. */
export function useApplyPromo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ lines, code }: { lines: QuoteLine[]; code: string }) => fetchQuote(lines, code),
    onSuccess: (quote, { lines, code }) => qc.setQueryData(quoteKey(lines, code), quote),
  })
}

export type CheckoutPayload = z.output<typeof checkoutSchema>

export function usePlaceOrder() {
  return useMutation<CheckoutResult, ApiError | Error, CheckoutPayload>({
    mutationKey: ['checkout', 'place'],
    mutationFn: (body) => apiFetch<CheckoutResult>('/checkout', { method: 'POST', body }),
  })
}

/** The fresh quote the API sends with OUT_OF_STOCK and PRICE_CHANGED. */
export function quoteFromError(e: unknown): CheckoutQuote | null {
  if (!isApiError(e)) return null
  const q = e.details.quote as CheckoutQuote | undefined
  return q && Array.isArray(q.lines) && typeof q.total === 'number' ? q : null
}
