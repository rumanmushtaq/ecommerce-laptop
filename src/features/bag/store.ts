'use client'

import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { BagQuoteLine, StoreProductDetail, StoreVariant } from '../../shared'

/** One line in the shopper's bag. Prices are a snapshot for display; the server re-prices at checkout. */
export interface BagLine {
  variantId: string
  slug: string
  productName: string
  variantName: string
  sku: string
  image: string | null
  /** paisa */
  price: number
  compareAtPrice: number | null
  quantity: number
}

export const MAX_PER_LINE = 9

interface BagState {
  lines: BagLine[]
  /** Increments on every add so the bag icon can replay its bump animation */
  pulse: number
  add: (line: Omit<BagLine, 'quantity'>, quantity?: number) => void
  setQuantity: (variantId: string, quantity: number) => void
  remove: (variantId: string) => void
  clear: () => void
  /**
   * Applies a server quote: new prices and names, quantities capped at what can be bought now, and lines that are
   * unavailable or out of stock dropped. Lines added after the quote was asked for are left alone.
   */
  applyQuote: (quote: BagQuoteLine[]) => void
}

export const useBag = create<BagState>()(
  persist(
    (set) => ({
      lines: [],
      pulse: 0,
      add: (line, quantity = 1) =>
        set((s) => {
          const existing = s.lines.find((l) => l.variantId === line.variantId)
          const lines = existing
            ? s.lines.map((l) => (l.variantId === line.variantId ? { ...l, ...line, quantity: Math.min(MAX_PER_LINE, l.quantity + quantity) } : l))
            : [...s.lines, { ...line, quantity: Math.min(MAX_PER_LINE, Math.max(1, quantity)) }]
          return { lines, pulse: s.pulse + 1 }
        }),
      setQuantity: (variantId, quantity) =>
        set((s) => ({
          lines:
            quantity <= 0
              ? s.lines.filter((l) => l.variantId !== variantId)
              : s.lines.map((l) => (l.variantId === variantId ? { ...l, quantity: Math.min(MAX_PER_LINE, quantity) } : l)),
        })),
      remove: (variantId) => set((s) => ({ lines: s.lines.filter((l) => l.variantId !== variantId) })),
      clear: () => set({ lines: [] }),
      applyQuote: (quote) =>
        set((s) => {
          const byId = new Map(quote.map((q) => [q.variantId, q]))
          const lines = s.lines.flatMap((l) => {
            const q = byId.get(l.variantId)
            if (!q) return [l]
            if (q.status === 'unavailable' || q.status === 'out_of_stock' || q.available <= 0) return []
            return [
              {
                ...l,
                slug: q.slug,
                productName: q.productName,
                variantName: q.variantName,
                sku: q.sku,
                image: q.image ?? l.image,
                price: q.price,
                compareAtPrice: q.compareAtPrice,
                quantity: Math.max(1, Math.min(l.quantity, q.available, MAX_PER_LINE)),
              },
            ]
          })
          return { lines }
        }),
    }),
    {
      name: 'noctis-bag-v2',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ lines: s.lines }),
      version: 1,
      // Rehydrated after mount (see rehydrateBag) so the server HTML and the first client render agree.
      skipHydration: true,
    },
  ),
)

let hydrated = false
/** Loads the saved bag once per tab. Called from the store provider after mount. */
export function rehydrateBag() {
  if (hydrated) return
  hydrated = true
  // No persist API when storage is blocked (private mode, disabled cookies): the bag then lives for this visit only
  void useBag.persist?.rehydrate()
}

export const bagCount = (lines: BagLine[]) => lines.reduce((n, l) => n + l.quantity, 0)
export const bagSubtotal = (lines: BagLine[]) => lines.reduce((n, l) => n + l.price * l.quantity, 0)

/** The bag line for one variant of a product. */
export function lineFromVariant(p: Pick<StoreProductDetail, 'slug' | 'name' | 'brand' | 'images'>, v: StoreVariant): Omit<BagLine, 'quantity'> {
  const image = v.image ?? p.images.find((i) => i.variantId === v.id)?.url ?? p.images[0]?.url ?? null
  return {
    variantId: v.id,
    slug: p.slug,
    productName: p.name,
    variantName: v.name,
    sku: v.sku,
    image,
    price: v.price,
    compareAtPrice: v.compareAtPrice,
  }
}
