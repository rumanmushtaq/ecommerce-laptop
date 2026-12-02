'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ShopFilters } from '../../shared'
import { clearedFilters, filtersFromUrl, shopHref } from './url'

export type FilterUpdate = Partial<ShopFilters> | ((current: ShopFilters) => Partial<ShopFilters>)

/**
 * The shop's filters live in the URL (shareable, survives reload, back button works).
 *
 * - `update(patch)` writes a new history entry right away (checkboxes, chips, sort, Enter in search).
 * - `updateDebounced(patch)` waits `delay` ms, then writes (typing in price / number boxes). The first write of a
 *   typing run adds a history entry and later ones replace it, so a run of edits is one Back step.
 *
 * It uses the browser History API, which Next's App Router syncs into usePathname/useSearchParams without a
 * server round trip; the page's TanStack queries react to the new filters. Every change resets `page`.
 */
export function useShopFilters({ delay = 450 }: { delay?: number } = {}) {
  const pathname = usePathname()
  const params = useSearchParams()
  const urlFilters = useMemo(() => filtersFromUrl(pathname, params ?? new URLSearchParams()), [pathname, params])
  // Next syncs the new URL into useSearchParams a moment after pushState. Until it does, show what the shopper
  // just chose, so a ticked checkbox or radio never flicks back to its old state.
  const [optimistic, setOptimistic] = useState<ShopFilters | null>(null)
  useEffect(() => setOptimistic(null), [urlFilters])
  const filters = optimistic ?? urlFilters
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pending = useRef<FilterUpdate[]>([])

  // Always start from the address bar, not a render-time snapshot, so rapid updates compose
  const current = () => filtersFromUrl(window.location.pathname, new URLSearchParams(window.location.search))

  // The URL our last debounced edit wrote: while the shopper keeps typing we replace that entry
  const typedHref = useRef<string | null>(null)

  /** `typing`: from a debounced edit — replaces the entry the same typing run created, otherwise pushes. */
  const write = useCallback((next: ShopFilters, typing: boolean) => {
    const href = shopHref({ ...next, page: 1 })
    const here = window.location.pathname + window.location.search
    if (href === here) return
    if (typing && typedHref.current === here) window.history.replaceState(null, '', href)
    else window.history.pushState(null, '', href)
    typedHref.current = typing ? href : null
    setOptimistic({ ...next, page: 1 })
  }, [])

  const apply = (base: ShopFilters, patches: FilterUpdate[]) =>
    patches.reduce<ShopFilters>((f, p) => ({ ...f, ...(typeof p === 'function' ? p(f) : p) }), base)

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    if (!pending.current.length) return
    const patches = pending.current
    pending.current = []
    write(apply(current(), patches), true)
  }, [write])

  const update = useCallback(
    (patch: FilterUpdate) => {
      // A pending debounced edit lands first, as part of this entry
      const patches = [...pending.current, patch]
      pending.current = []
      clearTimeout(timer.current)
      write(apply(current(), patches), false)
    },
    [write],
  )

  const updateDebounced = useCallback(
    (patch: FilterUpdate) => {
      pending.current.push(patch)
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, delay)
    },
    [flush, delay],
  )

  const clearAll = useCallback(() => {
    pending.current = []
    clearTimeout(timer.current)
    write(clearedFilters(current()), false)
  }, [write])

  // Back/forward drops any half-typed edit instead of re-applying it on top of the restored URL
  useEffect(() => {
    const drop = () => {
      pending.current = []
      clearTimeout(timer.current)
    }
    window.addEventListener('popstate', drop)
    return () => {
      window.removeEventListener('popstate', drop)
      clearTimeout(timer.current)
    }
  }, [])

  return { filters, update, updateDebounced, clearAll }
}

export type ShopFiltersApi = ReturnType<typeof useShopFilters>
