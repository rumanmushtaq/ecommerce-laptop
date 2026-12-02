'use client'

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { apiFetch } from '../../lib/api'
import type { StoreSuggestions } from '../../shared'
import { useDebouncedValue } from './useDebouncedValue'

/** Shortest query the API answers (shorter ones return empty lists, so we don't ask). */
export const SUGGEST_MIN_CHARS = 2

export const suggestKey = (term: string) => ['store', 'suggest', term.toLowerCase()] as const

/** One row of the suggestion list, already flattened and linked. */
export interface SuggestItem {
  /** stable and unique within one result, usable as a DOM id suffix */
  id: string
  kind: 'product' | 'category' | 'brand'
  label: string
  /** second line: brand for products, parent category for subcategories, "Brand" for brands */
  detail: string | null
  href: string
  image: string | null
  /** paisa, products only */
  price: number | null
  /** brand slug, category slug or product slug */
  slug: string
  /** categories only: the subcategory slug when the row is a subcategory */
  subcategory: string | null
}

/** Turns the API's grouped suggestions into one ordered list: products, then categories, then brands. */
export function flattenSuggestions(s: StoreSuggestions): SuggestItem[] {
  return [
    ...s.products.map<SuggestItem>((p) => ({
      id: `p-${p.slug}`,
      kind: 'product',
      label: p.name,
      detail: p.brand,
      href: `/product/${p.slug}`,
      image: p.image,
      price: p.price,
      slug: p.slug,
      subcategory: null,
    })),
    ...s.categories.map<SuggestItem>((c) => ({
      id: `c-${c.slug}${c.subcategory ? `-${c.subcategory}` : ''}`,
      kind: 'category',
      label: c.subcategoryName ?? c.name,
      detail: c.subcategory ? c.name : null,
      href: c.subcategory ? `/shop/${c.slug}/${c.subcategory}` : `/shop/${c.slug}`,
      image: null,
      price: null,
      slug: c.slug,
      subcategory: c.subcategory,
    })),
    ...s.brands.map<SuggestItem>((b) => ({
      id: `b-${b.slug}`,
      kind: 'brand',
      label: b.name,
      detail: 'Brand',
      href: `/shop?brand=${b.slug}`,
      image: null,
      price: null,
      slug: b.slug,
      subcategory: null,
    })),
  ]
}

/**
 * Search-as-you-type suggestions from `GET /api/store/suggest`.
 *
 *   const { items, isFetching, term } = useSuggest(text)
 *
 * - Waits `delay` ms after the last keystroke (default 180) and only asks once the trimmed text has 2+ characters;
 *   below that `items` is empty and nothing is fetched.
 * - Keeps the previous list on screen while the next one loads, and caches each term for a minute.
 * - `items` is the flattened, linked list for `<SuggestList>`; `data` is the raw API answer.
 */
export function useSuggest(text: string, { delay = 180, enabled = true }: { delay?: number; enabled?: boolean } = {}) {
  const term = useDebouncedValue(text.trim(), delay)
  const active = enabled && term.length >= SUGGEST_MIN_CHARS && text.trim().length >= SUGGEST_MIN_CHARS
  const query = useQuery({
    queryKey: suggestKey(term),
    queryFn: ({ signal }) => apiFetch<StoreSuggestions>(`/store/suggest?q=${encodeURIComponent(term)}`, { signal }),
    enabled: active,
    staleTime: 60_000,
    retry: false,
    placeholderData: keepPreviousData,
  })
  const data = active ? query.data : undefined
  const items = useMemo(() => (data ? flattenSuggestions(data) : []), [data])
  return {
    /** the debounced, trimmed text the list belongs to */
    term,
    items,
    data,
    isFetching: active && query.isFetching,
    isError: active && query.isError,
    /** true when a query is running or the list is non-empty: show the popup */
    open: active && (items.length > 0 || query.isFetching || query.isSuccess),
  }
}
