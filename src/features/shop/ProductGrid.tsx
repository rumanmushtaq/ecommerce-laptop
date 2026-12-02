'use client'

import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ProductCard, ProductCardSkeleton } from '../../components/store/ProductCard'
import type { StoreProductCard } from '../../shared'

/** Columns: 1 on phones, 2 from 640 px, 3 from 1024 px, 4 from 1440 px (matches GRID_COLS below). */
const BREAKPOINTS: [string, number][] = [
  ['(min-width: 1440px)', 4],
  ['(min-width: 1024px)', 3],
  ['(min-width: 640px)', 2],
]
// Non-overlapping ranges: Tailwind emits min-[1440px] before lg:, so overlapping rules would let lg: win at 1440
const GRID_COLS = 'grid-cols-1 sm:max-lg:grid-cols-2 lg:max-[1439.98px]:grid-cols-3 min-[1440px]:grid-cols-4'
/** Space under each card. It lives inside the cell (not grid gap) so every virtual row is exactly one cell tall. */
const CELL_PAD = 'pb-4 sm:pb-5'
const ESTIMATED_ROW = 520

/** Column count after mount; null on the server and the first client render (the CSS grid lays out alone). */
function useColumns() {
  const [cols, setCols] = useState<number | null>(null)
  useEffect(() => {
    const mqs = BREAKPOINTS.map(([q, n]) => [window.matchMedia(q), n] as const)
    const read = () => setCols(mqs.find(([mq]) => mq.matches)?.[1] ?? 1)
    read()
    mqs.forEach(([mq]) => mq.addEventListener('change', read))
    return () => mqs.forEach(([mq]) => mq.removeEventListener('change', read))
  }, [])
  return cols
}

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface ProductGridProps {
  items: StoreProductCard[]
  total: number
  hasNextPage: boolean
  isFetchingNextPage: boolean
  nextPageError: boolean
  fetchNextPage: () => void
  /** previous filters' results shown while the new ones load */
  stale: boolean
}

/**
 * The product grid. Rows are virtualized against the window (only rows near the viewport are in the DOM; the rest
 * is spacer padding), and the next page loads when the last rows come into range. Before hydration it renders the
 * first page as a plain CSS grid, so the server HTML is complete and nothing above the fold moves.
 */
export function ProductGrid({ items, total, hasNextPage, isFetchingNextPage, nextPageError, fetchNextPage, stale }: ProductGridProps) {
  const grid = useRef<HTMLDivElement>(null)
  const cols = useColumns()
  const [rowHeight, setRowHeight] = useState(ESTIMATED_ROW)
  const [scrollMargin, setScrollMargin] = useState(0)
  const rowCount = cols ? Math.ceil(items.length / cols) : 0

  const virtualizer = useWindowVirtualizer({
    count: rowCount,
    estimateSize: () => rowHeight,
    overscan: 2,
    scrollMargin,
  })

  // Track where the grid starts on the page and how tall one row is (cards in a row share one height)
  useIsoLayoutEffect(() => {
    const el = grid.current
    if (!el || !cols) return
    const measure = () => {
      const top = el.getBoundingClientRect().top + window.scrollY
      setScrollMargin((m) => (Math.abs(m - top) > 0.5 ? top : m))
      const cell = el.firstElementChild as HTMLElement | null
      if (cell?.offsetHeight) setRowHeight((h) => (Math.abs(h - cell.offsetHeight) > 0.5 ? cell.offsetHeight : h))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(document.body)
    ro.observe(el)
    return () => ro.disconnect()
  }, [cols])

  useEffect(() => {
    virtualizer.measure()
  }, [rowHeight, virtualizer])

  const virtualRows = cols ? virtualizer.getVirtualItems() : []
  const lastRow = virtualRows.length ? virtualRows[virtualRows.length - 1].index : -1

  useEffect(() => {
    if (!cols || !hasNextPage || isFetchingNextPage || nextPageError) return
    if (lastRow >= rowCount - 2) fetchNextPage()
  }, [cols, lastRow, rowCount, hasNextPage, isFetchingNextPage, nextPageError, fetchNextPage])

  let visible = items
  let padTop = 0
  let padBottom = 0
  let firstIndex = 0
  if (cols) {
    const first = virtualRows[0]
    const last = virtualRows[virtualRows.length - 1]
    if (first && last) {
      firstIndex = first.index * cols
      visible = items.slice(firstIndex, Math.min(items.length, (last.index + 1) * cols))
      padTop = first.start - scrollMargin
      padBottom = Math.max(0, virtualizer.getTotalSize() - (last.end - scrollMargin))
    } else visible = []
  }

  return (
    <div aria-busy={stale || isFetchingNextPage}>
      <div
        ref={grid}
        data-testid="product-grid"
        className={`grid gap-x-4 sm:gap-x-5 ${GRID_COLS} transition-opacity duration-300 ${stale ? 'opacity-50' : ''}`}
        style={{ paddingTop: padTop, paddingBottom: padBottom }}
      >
        {visible.map((p, i) => (
          <div key={p.slug} className={CELL_PAD} data-index={firstIndex + i}>
            <ProductCard product={p} priority={firstIndex + i < 4} />
          </div>
        ))}
      </div>

      {isFetchingNextPage && (
        <div className={`grid gap-x-4 sm:gap-x-5 ${GRID_COLS}`} data-testid="next-page-loading">
          {Array.from({ length: cols ?? 4 }, (_, i) => (
            <div key={i} className={CELL_PAD}>
              <ProductCardSkeleton />
            </div>
          ))}
          <span className="sr-only" role="status">
            Loading more products…
          </span>
        </div>
      )}

      {nextPageError && (
        <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-mist" role="alert">
          We couldn&apos;t load more products.
          <button type="button" onClick={fetchNextPage} className="h-10 rounded-full border border-white/15 px-5 text-bone hover:bg-white/10">
            Try again
          </button>
        </div>
      )}

      {!hasNextPage && !nextPageError && items.length > 0 && (
        <p data-testid="end-of-list" className="flex items-center justify-center gap-3 py-12 font-mono text-[11px] uppercase tracking-[0.2em] text-mist">
          <span aria-hidden className="h-px w-10 bg-white/15" />
          {total === 1 ? 'That’s the only match' : `You’ve seen all ${total.toLocaleString('en-US')}`}
          <span aria-hidden className="h-px w-10 bg-white/15" />
        </p>
      )}

      {hasNextPage && !isFetchingNextPage && !nextPageError && cols && (
        // Fallback for keyboards / when scrolling can't reach the trigger
        <div className="flex justify-center py-8">
          <button type="button" onClick={fetchNextPage} className="inline-flex h-11 items-center gap-2 rounded-full border border-white/15 px-6 text-sm text-bone hover:bg-white/10">
            Load more
          </button>
        </div>
      )}
    </div>
  )
}

/** Skeleton grid for the very first load (no data yet). */
export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className={`grid gap-x-4 sm:gap-x-5 ${GRID_COLS}`} data-testid="grid-skeleton" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={CELL_PAD}>
          <ProductCardSkeleton />
        </div>
      ))}
    </div>
  )
}
