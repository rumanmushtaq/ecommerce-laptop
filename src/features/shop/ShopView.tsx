'use client'

import { ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMediaQuery } from '../../lib/hooks'
import { SHOP_SORT_LABELS, SHOP_SORTS, type ShopFilters, type ShopSort, type StoreCategory } from '../../shared'
import { ActiveFilters } from './ActiveFilters'
import { useShopFacets, useShopProducts, useStoreCategories, type ShopInitialData } from './api'
import { CategoryNav } from './CategoryNav'
import { FilterDrawer } from './FilterDrawer'
import { FilterPanel } from './FilterPanel'
import { ProductGrid, ProductGridSkeleton } from './ProductGrid'
import { ShopSearch } from './ShopSearch'
import { EmptyState, ErrorState } from './ShopStates'
import { activeFilterCount, productsQuery, shopHref } from './url'
import { useShopFilters } from './useShopFilters'

const titleCase = (slug: string) => slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

/** Names for the heading, breadcrumb and empty state; falls back to the slug while categories are unknown. */
export function shopNames(f: Pick<ShopFilters, 'category' | 'subcategory'>, categories: StoreCategory[]) {
  const cat = f.category ? categories.find((c) => c.slug === f.category) : undefined
  const sub = f.subcategory ? cat?.subcategories.find((s) => s.slug === f.subcategory) : undefined
  const catName = f.category ? (cat?.name ?? titleCase(f.category)) : null
  const subName = f.subcategory ? (sub?.name ?? titleCase(f.subcategory)) : null
  const title = subName ?? catName ?? 'All products'
  const noun = (subName && catName && subName !== catName ? `${subName} ${catName}` : (subName ?? catName ?? 'products')).toLowerCase()
  return { catName, subName, title, noun }
}

function SortSelect({ value, onChange }: { value: ShopSort; onChange: (s: ShopSort) => void }) {
  return (
    <label className="relative flex h-11 shrink-0 items-center gap-2 rounded-full border border-fg/10 bg-fg/[0.04] pl-4 pr-8 text-sm focus-within:border-ember/60 light:focus-within:border-ember-fg">
      <span className="text-mist max-sm:sr-only">Sort by</span>
      <select value={value} onChange={(e) => onChange(e.target.value as ShopSort)} className="h-full max-w-[9.5rem] cursor-pointer appearance-none bg-transparent text-bone outline-none sm:max-w-none">
        {SHOP_SORTS.map((s) => (
          <option key={s} value={s} className="bg-graphite">
            {SHOP_SORT_LABELS[s]}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-mist" aria-hidden />
    </label>
  )
}

/** The shop page: header, category navigation, filter sidebar / drawer, chips and the infinite product grid. */
export function ShopView({ initial }: { initial: ShopInitialData | null }) {
  const api = useShopFilters()
  const { filters, update, clearAll } = api
  const products = useShopProducts(filters, initial)
  const facets = useShopFacets(filters, initial)
  const categoriesQuery = useStoreCategories(initial)
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data])

  // null until known: before hydration the sidebar is in the HTML (CSS hides it on small screens)
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])
  useEffect(() => {
    if (isDesktop) setDrawerOpen(false)
  }, [isDesktop])

  const navigate = useCallback((to: ShopFilters) => update(to), [update])

  // After a filter change, bring the top of the results back into view if the shopper had scrolled past it
  const results = useRef<HTMLElement>(null)
  const qs = productsQuery(filters)
  const lastQs = useRef(qs)
  useEffect(() => {
    if (lastQs.current === qs) return
    lastQs.current = qs
    const el = results.current
    if (!el || drawerOpen) return
    const top = el.getBoundingClientRect().top + window.scrollY - 88
    if (window.scrollY > top) window.scrollTo({ top, behavior: 'auto' })
  }, [qs, drawerOpen])

  const { catName, subName, title, noun } = shopNames(filters, categories)
  const items = useMemo(() => products.data?.pages.flatMap((p) => p.items) ?? [], [products.data])
  const total = products.data?.pages[0]?.total ?? null
  const filterCount = activeFilterCount(filters)
  const showSidebar = !mounted || isDesktop

  const panel = (
    <FilterPanel filters={filters} facets={facets.data} facetsError={facets.isError} categories={categories} api={api} onNavigate={navigate} />
  )

  let body
  if (products.isError && !products.data) body = <ErrorState onRetry={() => void products.refetch()} retrying={products.isFetching} />
  else if (!products.data) body = <ProductGridSkeleton />
  else if (total === 0)
    body = <EmptyState noun={noun} query={filters.q} canClear={filterCount > 0} onClear={clearAll} />
  else
    body = (
      <ProductGrid
        items={items}
        total={total ?? 0}
        hasNextPage={!!products.hasNextPage}
        isFetchingNextPage={products.isFetchingNextPage}
        nextPageError={products.isFetchNextPageError}
        fetchNextPage={() => void products.fetchNextPage()}
        stale={products.isPlaceholderData}
      />
    )

  return (
    // data-ready flips once React owns the page; filter clicks before that would be lost on hydration
    <div data-ready={mounted ? 'true' : undefined} className="mx-auto w-full max-w-[1520px] section-pad pb-24 pt-28 lg:pt-32">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-mist">
          <li>
            <Link href="/" className="hover:text-bone">
              Home
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="h-3 w-3" />
          </li>
          <li>
            {catName ? (
              <a href={shopHref({ ...filters, category: undefined, subcategory: undefined, specs: {} })} onClick={(e) => { e.preventDefault(); navigate({ ...filters, category: undefined, subcategory: undefined, specs: {} }) }} className="hover:text-bone">
                Shop
              </a>
            ) : (
              <span aria-current="page" className="text-bone">
                Shop
              </span>
            )}
          </li>
          {catName && (
            <>
              <li aria-hidden>
                <ChevronRight className="h-3 w-3" />
              </li>
              <li>
                {subName ? (
                  <a href={shopHref({ ...filters, subcategory: undefined })} onClick={(e) => { e.preventDefault(); navigate({ ...filters, subcategory: undefined }) }} className="hover:text-bone">
                    {catName}
                  </a>
                ) : (
                  <span aria-current="page" className="text-bone">
                    {catName}
                  </span>
                )}
              </li>
            </>
          )}
          {subName && (
            <>
              <li aria-hidden>
                <ChevronRight className="h-3 w-3" />
              </li>
              <li>
                <span aria-current="page" className="text-bone">
                  {subName}
                </span>
              </li>
            </>
          )}
        </ol>
      </nav>

      <header className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-[clamp(2rem,4.4vw,3.6rem)] font-medium leading-[1] tracking-[-0.04em]">{title}</h1>
          <p className="mt-3 text-sm text-mist" role="status" aria-live="polite" aria-atomic="true" data-testid="result-count">
            {total === null ? (products.isError ? 'Results unavailable' : 'Loading products…') : `${total.toLocaleString('en-US')} ${total === 1 ? 'product' : 'products'}${filters.q ? ` for “${filters.q}”` : ''}`}
          </p>
        </div>
        <div className="flex w-full items-center gap-2 lg:max-w-[560px]">
          <ShopSearch q={filters.q} update={update} />
          <SortSelect value={filters.sort} onChange={(sort) => update({ sort })} />
        </div>
      </header>

      <div className="mt-7">
        <CategoryNav filters={filters} categories={categories} facets={facets.data} onNavigate={navigate} />
      </div>

      <div className="mt-8 lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-10">
        <aside aria-label="Filters" className="hidden lg:block">
          {showSidebar && <div className="sticky top-24 max-h-[calc(100svh-7rem)] overflow-y-auto overscroll-contain pb-6 pr-2 no-scrollbar">{panel}</div>}
        </aside>

        <section id="shop-results" ref={results} aria-label="Products" className="min-w-0 scroll-mt-24">
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={drawerOpen}
              data-testid="open-filters"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-fg/15 px-4 text-sm text-bone hover:bg-fg/10 lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              Filters
              {filterCount > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-ember px-1 font-mono text-[10px] font-semibold text-night">{filterCount}</span>}
            </button>
            <ActiveFilters filters={filters} facets={facets.data} onRemove={(patch) => update(patch)} onClearAll={clearAll} />
          </div>
          {body}
        </section>
      </div>

      <FilterDrawer open={drawerOpen && !isDesktop} onClose={closeDrawer} total={total} loading={products.isFetching && !products.isFetchingNextPage} onClearAll={clearAll} canClear={filterCount > 0}>
        {panel}
      </FilterDrawer>
    </div>
  )
}
