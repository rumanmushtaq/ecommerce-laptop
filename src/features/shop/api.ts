'use client'

import { keepPreviousData, useInfiniteQuery, useQuery, type InfiniteData } from '@tanstack/react-query'
import { apiFetch, isApiError } from '../../lib/api'
import type { ShopFilters, StoreCategory, StoreFacets, StoreProductPage } from '../../shared'
import { facetsQuery, productsQuery, SHOP_PAGE_SIZE } from './url'

/** Query keys for the storefront lists (the strings are the API query, so equal filters share a cache entry). */
export const shopKeys = {
  products: (qs: string) => ['store', 'products', qs] as const,
  facets: (qs: string) => ['store', 'facets', qs] as const,
  categories: () => ['store', 'categories'] as const,
}

/** What the server rendered, handed to the client so the first paint needs no request. */
export interface ShopInitialData {
  /** productsQuery() of the filters the server used */
  productsQs: string
  facetsQs: string
  products: StoreProductPage | null
  facets: StoreFacets | null
  categories: StoreCategory[] | null
}

// One quick retry for blips, none for 4xx; an API that is down shows the calm error state fast
const retry = (count: number, e: unknown) => count < 1 && !(isApiError(e) && e.status >= 400 && e.status < 500)

const withQs = (path: string, qs: string, extra?: string) => `${path}?${[qs, extra].filter(Boolean).join('&')}`

export function useShopProducts(filters: ShopFilters, initial: ShopInitialData | null) {
  const qs = productsQuery(filters)
  const seeded = initial?.products && initial.productsQs === qs ? initial.products : null
  return useInfiniteQuery({
    queryKey: shopKeys.products(qs),
    queryFn: ({ pageParam, signal }) =>
      apiFetch<StoreProductPage>(withQs('/store/products', qs, `page=${pageParam}&pageSize=${SHOP_PAGE_SIZE}`), { signal }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
    initialData: seeded ? ({ pages: [seeded], pageParams: [1] } satisfies InfiniteData<StoreProductPage, number>) : undefined,
    // Keep showing the previous results (dimmed) while a filter change loads: the grid never blanks
    placeholderData: keepPreviousData,
    retry,
    retryDelay: 400,
  })
}

export function useShopFacets(filters: ShopFilters, initial: ShopInitialData | null) {
  const qs = facetsQuery(filters)
  return useQuery({
    queryKey: shopKeys.facets(qs),
    queryFn: ({ signal }) => apiFetch<StoreFacets>(withQs('/store/facets', qs), { signal }),
    initialData: initial?.facets && initial.facetsQs === qs ? initial.facets : undefined,
    placeholderData: keepPreviousData,
    retry,
    retryDelay: 400,
  })
}

export function useStoreCategories(initial: ShopInitialData | null) {
  return useQuery({
    queryKey: shopKeys.categories(),
    queryFn: ({ signal }) => apiFetch<{ items: StoreCategory[] }>('/store/categories', { signal }).then((r) => r.items),
    initialData: initial?.categories ?? undefined,
    staleTime: 5 * 60_000,
    retry,
    retryDelay: 400,
  })
}
