'use client'

import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { BagQuoteLine } from '../../shared'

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
  /** Applies a server quote: new prices, reduced quantities, and drops unavailable lines. */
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
            if (!q || q.status === 'unavailable' || q.status === 'out_of_stock' || q.quantity <= 0) return []
            return [{ ...l, price: q.price, compareAtPrice: q.compareAtPrice, image: q.image ?? l.image, quantity: q.quantity }]
          })
          return { lines }
        }),
    }),
    {
      name: 'noctis-bag-v2',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ lines: s.lines }),
      version: 1,
    },
  ),
)

export const bagCount = (lines: BagLine[]) => lines.reduce((n, l) => n + l.quantity, 0)
export const bagSubtotal = (lines: BagLine[]) => lines.reduce((n, l) => n + l.price * l.quantity, 0)
