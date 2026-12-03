'use client'

import { Search, Star } from 'lucide-react'
import { useId, useState } from 'react'
import type { ShopFilters, SpecFilter, StoreCategory, StoreFacets } from '../../shared'
import { CheckRow, FilterLink, FilterSection, NumberBox, Toggle } from './controls'
import { PriceRange } from './PriceRange'
import type { ShopFiltersApi } from './useShopFilters'

type Spec = StoreFacets['specs'][number]

const toggleIn = (list: string[], v: string, on: boolean) => (on ? [...new Set([...list, v])] : list.filter((x) => x !== v))

function setSpec(specs: Record<string, SpecFilter>, key: string, value: SpecFilter | null) {
  const next = { ...specs }
  if (value) next[key] = value
  else delete next[key]
  return next
}

function CategoryList({ filters, facets, categories, onNavigate }: { filters: ShopFilters; facets?: StoreFacets; categories: StoreCategory[]; onNavigate: (to: ShopFilters) => void }) {
  // Facet counts follow the other filters; fall back to plain catalogue counts while they load
  const counts = new Map(facets?.categories.map((c) => [c.slug, c]))
  const go = (category?: string, subcategory?: string) => ({ ...filters, category, subcategory, specs: category === filters.category ? filters.specs : {}, page: 1 })
  const row = (active: boolean) =>
    `flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors pointer-coarse:py-2.5 ${active ? 'bg-fg/[0.07] text-bone' : 'text-bone/75 hover:bg-fg/[0.04] hover:text-bone'}`
  return (
    <ul className="space-y-0.5">
      <li>
        <FilterLink to={go()} onNavigate={onNavigate} aria-current={!filters.category ? 'page' : undefined} className={row(!filters.category)}>
          All products
        </FilterLink>
      </li>
      {categories.map((c) => {
        const fc = counts.get(c.slug)
        const active = filters.category === c.slug
        return (
          <li key={c.slug}>
            <FilterLink to={go(c.slug)} onNavigate={onNavigate} aria-current={active && !filters.subcategory ? 'page' : undefined} className={row(active && !filters.subcategory)}>
              <span className="truncate">{c.name}</span>
              <span className="font-mono text-[11px] tabular-nums text-mist">{fc ? fc.count : c.productCount}</span>
            </FilterLink>
            {active && c.subcategories.length > 1 && (
              <ul className="ml-3 mt-0.5 space-y-0.5 border-l border-fg/[0.08] pl-2">
                {c.subcategories.map((s) => {
                  const subActive = filters.subcategory === s.slug
                  const count = fc?.subcategories.find((x) => x.slug === s.slug)?.count ?? s.productCount
                  return (
                    <li key={s.slug}>
                      <FilterLink to={go(c.slug, s.slug)} onNavigate={onNavigate} aria-current={subActive ? 'page' : undefined} className={row(subActive)}>
                        <span className="truncate">{s.name}</span>
                        <span className="font-mono text-[11px] tabular-nums text-mist">{count}</span>
                      </FilterLink>
                    </li>
                  )
                })}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function BrandList({ filters, facets, update }: { filters: ShopFilters; facets: StoreFacets; update: ShopFiltersApi['update'] }) {
  const [search, setSearch] = useState('')
  const brands = facets.brands
  const shown = search ? brands.filter((b) => b.label.toLowerCase().includes(search.trim().toLowerCase())) : brands
  return (
    <>
      {brands.length > 8 && (
        <label className="mb-2 flex items-center gap-2 rounded-xl border border-fg/10 bg-fg/[0.03] px-2.5 focus-within:border-ember/60 light:focus-within:border-ember-fg">
          <Search className="h-3.5 w-3.5 text-mist" aria-hidden />
          <span className="sr-only">Search brands</span>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search brands" className="h-9 w-full pointer-coarse:h-10 bg-transparent text-sm outline-none placeholder:text-mist/60" />
        </label>
      )}
      <div className="max-h-64 space-y-0.5 overflow-y-auto overscroll-contain pr-1">
        {shown.map((b) => (
          <CheckRow
            key={b.slug}
            label={b.label}
            count={b.count}
            checked={filters.brands.includes(b.slug)}
            onChange={(on) => update((f) => ({ brands: toggleIn(f.brands, b.slug, on) }))}
            testId={`brand-${b.slug}`}
          />
        ))}
        {shown.length === 0 && <p className="px-1.5 py-2 text-xs text-mist">No brand matches “{search}”.</p>}
      </div>
    </>
  )
}

function NumberSpec({ spec, value, onChange }: { spec: Spec; value?: SpecFilter; onChange: (v: SpecFilter | null) => void }) {
  const cur = value && !('values' in value) ? value : {}
  const fromUrl = { lo: cur.min === undefined ? '' : String(cur.min), hi: cur.max === undefined ? '' : String(cur.max) }
  const [text, setText] = useState(fromUrl)
  const [seen, setSeen] = useState(fromUrl)
  if (seen.lo !== fromUrl.lo || seen.hi !== fromUrl.hi) {
    setSeen(fromUrl)
    setText(fromUrl)
  }
  const commit = (next: { lo: string; hi: string }) => {
    setText(next)
    const min = next.lo === '' ? undefined : Number(next.lo)
    const max = next.hi === '' ? undefined : Number(next.hi)
    const ok = (n?: number) => n === undefined || Number.isFinite(n)
    if (!ok(min) || !ok(max)) return
    onChange(min === undefined && max === undefined ? null : { min, max })
  }
  const unit = spec.unit ?? undefined
  return (
    <div className="flex items-center gap-2">
      <NumberBox label={`${spec.name} minimum`} value={text.lo} suffix={unit} placeholder={spec.range ? String(spec.range.min) : 'Min'} onChange={(lo) => commit({ ...text, lo })} />
      <span aria-hidden className="text-mist">–</span>
      <NumberBox label={`${spec.name} maximum`} value={text.hi} suffix={unit} placeholder={spec.range ? String(spec.range.max) : 'Max'} onChange={(hi) => commit({ ...text, hi })} />
    </div>
  )
}

export interface FilterPanelProps {
  filters: ShopFilters
  facets?: StoreFacets
  facetsError?: boolean
  categories: StoreCategory[]
  api: ShopFiltersApi
  onNavigate: (to: ShopFilters) => void
}

/** The whole filter column: categories, brands, price, availability, rating, then the category's own specs. */
export function FilterPanel({ filters, facets, facetsError, categories, api, onNavigate }: FilterPanelProps) {
  const { update, updateDebounced } = api
  const ratingName = useId()
  return (
    <div className="text-sm">
      {categories.length > 0 && (
        <FilterSection title="Category" testId="filter-category">
          <CategoryList filters={filters} facets={facets} categories={categories} onNavigate={onNavigate} />
        </FilterSection>
      )}

      {facetsError && !facets && <p className="py-4 text-xs leading-relaxed text-mist">Filter counts are unavailable right now. Results still update as you choose.</p>}

      {facets && facets.brands.length > 0 && (
        <FilterSection title="Brand" testId="filter-brand">
          <BrandList filters={filters} facets={facets} update={update} />
        </FilterSection>
      )}

      <FilterSection title="Price" testId="filter-price">
        <PriceRange
          bounds={facets?.price ?? null}
          minPrice={filters.minPrice}
          maxPrice={filters.maxPrice}
          onChange={(minPrice, maxPrice) => updateDebounced({ minPrice, maxPrice })}
        />
      </FilterSection>

      <FilterSection title="Availability" testId="filter-stock">
        <Toggle label="In stock only" checked={filters.inStock} detail={facets ? facets.inStock : undefined} onChange={(inStock) => update({ inStock })} />
      </FilterSection>

      <FilterSection title="Rating" testId="filter-rating">
        <div role="radiogroup" aria-label="Minimum rating" className="space-y-0.5">
          {[undefined, 4, 3, 2].map((r) => {
            const count = r ? facets?.ratings.find((x) => x.rating === r)?.count : undefined
            const on = filters.rating === r
            return (
              <label key={r ?? 0} className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors pointer-coarse:py-2.5 hover:bg-fg/[0.04] ${on ? 'text-bone' : 'text-bone/80'}`}>
                <input type="radio" name={ratingName} checked={on} onChange={() => update({ rating: r })} className="h-4 w-4 accent-[#ff7a1a]" />
                <span className="flex flex-1 items-center gap-1">
                  {r ? (
                    <>
                      {r}
                      <Star className="h-3.5 w-3.5 fill-ember text-ember-fg" aria-hidden />
                      <span>&amp; up</span>
                    </>
                  ) : (
                    'Any rating'
                  )}
                </span>
                {count !== undefined && <span className="font-mono text-[11px] tabular-nums text-mist">{count}</span>}
              </label>
            )
          })}
        </div>
      </FilterSection>

      {facets?.specs.map((spec) => (
        <FilterSection key={spec.key} title={spec.unit && spec.type === 'NUMBER' ? `${spec.name} (${spec.unit})` : spec.name} testId={`filter-spec-${spec.key}`}>
          {spec.type === 'NUMBER' ? (
            <NumberSpec spec={spec} value={filters.specs[spec.key]} onChange={(v) => updateDebounced((f) => ({ specs: setSpec(f.specs, spec.key, v) }))} />
          ) : (
            <div className="max-h-64 space-y-0.5 overflow-y-auto overscroll-contain pr-1">
              {spec.options.map((o) => {
                const cur = filters.specs[spec.key]
                const values = cur && 'values' in cur ? cur.values : []
                return (
                  <CheckRow
                    key={o.value}
                    label={o.label}
                    count={o.count}
                    checked={values.includes(o.value)}
                    onChange={(on) =>
                      update((f) => {
                        const c = f.specs[spec.key]
                        const next = toggleIn(c && 'values' in c ? c.values : [], o.value, on)
                        return { specs: setSpec(f.specs, spec.key, next.length ? { values: next } : null) }
                      })
                    }
                  />
                )
              })}
            </div>
          )}
        </FilterSection>
      ))}
    </div>
  )
}
