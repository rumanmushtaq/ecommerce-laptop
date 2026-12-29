'use client'

import { ArrowUpRight } from 'lucide-react'
import type { ShopFilters, StoreCategory, StoreFacets } from '../../shared'
import { FilterLink } from './controls'

// Studio shots for the seeded categories, used until a category has its own image
const FALLBACK_IMAGE: Record<string, string> = {
  laptops: '/renders/eclipse.webp',
  desktops: '/renders/forge.webp',
  monitors: '/renders/odyssey.webp',
  accessories: '/renders/keyboard.webp',
}

/** Category tiles (no category chosen) or subcategory pills (inside a category). */
export function CategoryNav({
  filters,
  categories,
  facets,
  onNavigate,
}: {
  filters: ShopFilters
  categories: StoreCategory[]
  facets?: StoreFacets
  onNavigate: (to: ShopFilters) => void
}) {
  if (!categories.length) return null
  const counts = new Map(facets?.categories.map((c) => [c.slug, c]))

  if (!filters.category) {
    return (
      <nav aria-label="Categories" className="-mx-4 overflow-x-auto px-4 pb-2 no-scrollbar sm:mx-0 sm:px-0">
        <ul className="flex gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((c) => {
            const image = c.image ?? FALLBACK_IMAGE[c.slug] ?? null
            const count = counts.get(c.slug)?.count ?? c.productCount
            return (
              <li key={c.slug} className="w-[62vw] max-w-[260px] shrink-0 sm:w-auto sm:max-w-none">
                <FilterLink
                  to={{ ...filters, category: c.slug, subcategory: undefined, specs: {}, page: 1 }}
                  onNavigate={onNavigate}
                  data-testid={`category-tile-${c.slug}`}
                  className="group relative flex h-[118px] overflow-hidden rounded-[22px] border border-fg/[0.08] bg-[radial-gradient(120%_120%_at_100%_0%,rgba(255,122,26,0.28),transparent_55%),linear-gradient(160deg,var(--card-top),var(--card-bot))] p-4 transition-[transform,border-color] duration-500 hover:-translate-y-1 hover:border-ember/40"
                >
                  <span className="relative z-10 flex flex-col justify-between">
                    <span className="text-base font-medium tracking-tight">{c.name}</span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-mist">
                      {count} {count === 1 ? 'item' : 'items'}
                    </span>
                  </span>
                  {image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={image.startsWith('/renders/') ? image.replace(/\.webp$/, '-800.webp') : image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="pointer-events-none absolute -right-4 bottom-[-12%] h-[105%] w-[62%] object-contain drop-shadow-[0_14px_18px_color-mix(in_srgb,var(--shade)_50%,transparent)] transition-transform duration-700 ease-[cubic-bezier(.16,1,.3,1)] group-hover:-translate-y-1.5 group-hover:scale-105"
                    />
                  )}
                  <ArrowUpRight className="absolute right-3 top-3 h-4 w-4 text-mist transition-colors group-hover:text-ember-fg" aria-hidden />
                </FilterLink>
              </li>
            )
          })}
        </ul>
      </nav>
    )
  }

  const cat = categories.find((c) => c.slug === filters.category)
  if (!cat || cat.subcategories.length < 2) return null
  const fc = counts.get(cat.slug)
  const pill = (active: boolean) =>
    `inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm transition-colors pointer-coarse:h-10 ${
      active ? 'border-ember/60 bg-ember/15 text-bone' : 'border-fg/10 text-bone/75 hover:border-fg/25 hover:text-bone'
    }`
  return (
    <nav aria-label={`${cat.name} types`} className="-mx-4 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
      <ul className="flex gap-2 sm:flex-wrap">
        <li>
          <FilterLink to={{ ...filters, subcategory: undefined, page: 1 }} onNavigate={onNavigate} aria-current={!filters.subcategory ? 'page' : undefined} className={pill(!filters.subcategory)}>
            All {cat.name.toLowerCase()}
          </FilterLink>
        </li>
        {cat.subcategories.map((s) => {
          const active = filters.subcategory === s.slug
          const count = fc?.subcategories.find((x) => x.slug === s.slug)?.count ?? s.productCount
          return (
            <li key={s.slug}>
              <FilterLink to={{ ...filters, subcategory: s.slug, page: 1 }} onNavigate={onNavigate} aria-current={active ? 'page' : undefined} className={pill(active)} data-testid={`subcategory-pill-${s.slug}`}>
                {s.name}
                <span className="font-mono text-[11px] text-mist">{count}</span>
              </FilterLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
