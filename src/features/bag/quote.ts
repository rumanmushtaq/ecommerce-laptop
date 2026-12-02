'use client'

import { useMutation } from '@tanstack/react-query'
import { apiFetch } from '../../lib/api'
import type { BagQuoteInput, BagQuoteLine } from '../../shared'
import { useBag, type BagLine } from './store'

export interface BagQuote {
  lines: BagQuoteLine[]
  subtotal: number
}

/** What a quote changed, in words the bag can show. */
export interface QuoteChanges {
  priced: string[]
  reduced: string[]
  removed: string[]
}

export function diffQuote(before: BagLine[], quote: BagQuoteLine[]): QuoteChanges {
  const byId = new Map(quote.map((q) => [q.variantId, q]))
  const changes: QuoteChanges = { priced: [], reduced: [], removed: [] }
  for (const l of before) {
    const q = byId.get(l.variantId)
    if (!q) continue
    if (q.status === 'unavailable' || q.status === 'out_of_stock' || q.available <= 0) changes.removed.push(l.productName)
    else {
      if (q.price !== l.price) changes.priced.push(l.productName)
      if (Math.min(l.quantity, q.available) < l.quantity) changes.reduced.push(l.productName)
    }
  }
  return changes
}

export const hasChanges = (c: QuoteChanges | undefined): c is QuoteChanges => !!c && c.priced.length + c.reduced.length + c.removed.length > 0

/** One sentence per kind of change, e.g. "Zephyrus G16 is no longer available and was removed." */
export function describeChanges(c: QuoteChanges): string[] {
  const names = (xs: string[]) => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)
  const out: string[] = []
  if (c.removed.length) out.push(`${names(c.removed)} ${c.removed.length === 1 ? 'is' : 'are'} no longer available and ${c.removed.length === 1 ? 'was' : 'were'} removed.`)
  if (c.reduced.length) out.push(`Only a few of ${names(c.reduced)} are left, so we lowered the quantity.`)
  if (c.priced.length) out.push(`The price of ${names(c.priced)} has changed since you added ${c.priced.length === 1 ? 'it' : 'them'}.`)
  return out
}

/**
 * Re-prices the bag on the server (POST /store/bag/quote) and applies the result: fresh prices, quantities capped at
 * stock, unavailable lines dropped. `data.changes` says what changed so the drawer can tell the shopper.
 */
export function useBagQuote() {
  const applyQuote = useBag((s) => s.applyQuote)
  return useMutation({
    mutationKey: ['store', 'bag', 'quote'],
    mutationFn: async (lines: BagLine[]) => {
      const body: BagQuoteInput = { lines: lines.slice(0, 50).map((l) => ({ variantId: l.variantId, quantity: Math.min(9, Math.max(1, l.quantity)) })) }
      const quote = await apiFetch<BagQuote>('/store/bag/quote', { method: 'POST', body })
      return { quote, changes: diffQuote(lines, quote.lines) }
    },
    onSuccess: ({ quote }) => applyQuote(quote.lines),
  })
}
