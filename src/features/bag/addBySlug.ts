'use client'

import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { apiFetch, isApiError } from '../../lib/api'
import { useStore } from '../../lib/store'
import type { StoreProductDetail, StoreVariant } from '../../shared'
import { lineFromVariant, useBag } from './store'

export const productQueryKey = (slug: string) => ['store', 'product', slug] as const

/** One product from the storefront API, cached for a few minutes so repeat clicks don't refetch. */
export function fetchProduct(qc: QueryClient, slug: string) {
  return qc.fetchQuery({
    queryKey: productQueryKey(slug),
    queryFn: ({ signal }) => apiFetch<StoreProductDetail>(`/store/products/${encodeURIComponent(slug)}`, { signal }),
    staleTime: 5 * 60_000,
  })
}

export type VariantPreference = Partial<StoreVariant['options']>

/**
 * The variant to add for a one-click "Add to bag": an in-stock variant matching every preferred option if there is
 * one, otherwise the first in-stock variant (variants arrive sorted by sortOrder, then price).
 */
export function pickVariant(p: StoreProductDetail, prefer?: VariantPreference): StoreVariant | null {
  const inStock = p.variants.filter((v) => v.inStock)
  if (prefer) {
    const keys = (Object.keys(prefer) as (keyof VariantPreference)[]).filter((k) => prefer[k])
    const exact = inStock.find((v) => keys.every((k) => v.options[k] === prefer[k]))
    if (exact) return exact
  }
  return inStock[0] ?? null
}

class SoldOut extends Error {}

/**
 * "Add to bag" for products the page only knows by slug (the landing page's static cards): looks the product up,
 * adds its first in-stock variant and confirms with a toast. Failures end in a calm toast, never a thrown error.
 */
export function useAddBySlug() {
  const qc = useQueryClient()
  const add = useBag((s) => s.add)
  const { toast } = useStore()
  return useMutation({
    mutationFn: async ({ slug, prefer }: { slug: string; prefer?: VariantPreference; label?: string }) => {
      const product = await fetchProduct(qc, slug)
      const variant = pickVariant(product, prefer)
      if (!variant) throw new SoldOut()
      const line = lineFromVariant(product, variant)
      add(line)
      return { product, variant, line }
    },
    onSuccess: ({ product, variant, line }) =>
      toast({
        title: 'Added to bag',
        body: `${product.brand.name} ${product.name}${product.variants.length > 1 ? ` · ${variant.name}` : ''}`,
        image: line.image ?? undefined,
      }),
    onError: (e, { label }) => {
      const name = label ?? 'This item'
      if (e instanceof SoldOut) toast({ title: 'Sold out for now', body: `${name} is out of stock. We restock most machines within a week.` })
      else if (isApiError(e) && e.status === 404) toast({ title: 'No longer available', body: `${name} has left the store.` })
      else toast({ title: "Couldn't add to bag", body: 'The store is taking a short break. Please try again in a moment.' })
    },
  })
}
