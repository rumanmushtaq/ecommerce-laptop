'use client'

import { useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { MAX_PER_LINE, useBag, type BagLine } from '@/features/bag'
import type { BagQuoteLine, CheckoutQuote } from '@/shared'

/** Who placed the last order in this tab, so the confirmation page can offer "create an account" pre-filled. */
export interface LastOrder {
  number: string
  name: string
  email: string | null
}

interface CheckoutState {
  lastOrder: LastOrder | null
  setLastOrder: (o: LastOrder) => void
}

export const useCheckoutStore = create<CheckoutState>()(
  persist(
    (set) => ({
      lastOrder: null,
      setLastOrder: (lastOrder) => set({ lastOrder }),
    }),
    { name: 'noctis-last-order', storage: createJSONStorage(() => sessionStorage), version: 1 },
  ),
)

/** True once the saved bag has been read from localStorage (it loads after mount, see rehydrateBag). */
export function useBagHydrated() {
  return useSyncExternalStore(
    // Blocked storage leaves no persist API: nothing to load, so the bag counts as loaded
    (cb) => useBag.persist?.onFinishHydration(cb) ?? (() => undefined),
    () => useBag.persist?.hasHydrated() ?? true,
    () => false,
  )
}

/**
 * Brings the bag in line with a checkout quote from the API (OUT_OF_STOCK, PRICE_CHANGED): new prices, quantities
 * lowered to what the quote allows, and lines the quote dropped (sold out) removed.
 */
export function syncBagWithQuote(quote: CheckoutQuote) {
  const byId = new Map(quote.lines.map((q) => [q.variantId, q]))
  const lines: BagQuoteLine[] = useBag.getState().lines.map((l: BagLine) => {
    const q = byId.get(l.variantId)
    if (!q || q.quantity <= 0) return { ...l, available: 0, status: 'out_of_stock' }
    const available = Math.min(MAX_PER_LINE, q.quantity)
    return {
      ...l,
      productName: q.productName,
      variantName: q.variantName,
      sku: q.sku,
      image: q.image ?? l.image,
      price: q.price,
      quantity: q.quantity,
      available,
      status: q.quantity < l.quantity ? 'reduced' : 'ok',
    }
  })
  useBag.getState().applyQuote(lines)
}
