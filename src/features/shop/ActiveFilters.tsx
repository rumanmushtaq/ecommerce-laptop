'use client'

import { X } from 'lucide-react'
import { formatPKR, type ShopFilters, type StoreFacets } from '../../shared'

interface Chip {
  id: string
  label: string
  remove: (f: ShopFilters) => Partial<ShopFilters>
}

const withoutSpec = (f: ShopFilters, key: string) => {
  const specs = { ...f.specs }
  delete specs[key]
  return specs
}

/** One removable chip per active filter, plus "Clear all". Labels come from the facets when known. */
export function buildChips(filters: ShopFilters, facets?: StoreFacets): Chip[] {
  const chips: Chip[] = []
  if (filters.q) chips.push({ id: 'q', label: `“${filters.q}”`, remove: () => ({ q: undefined }) })
  for (const slug of filters.brands) {
    const label = facets?.brands.find((b) => b.slug === slug)?.label ?? slug
    chips.push({ id: `brand-${slug}`, label, remove: (f) => ({ brands: f.brands.filter((b) => b !== slug) }) })
  }
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    const { minPrice: lo, maxPrice: hi } = filters
    const label = lo !== undefined && hi !== undefined ? `${formatPKR(lo)} – ${formatPKR(hi)}` : lo !== undefined ? `From ${formatPKR(lo)}` : `Up to ${formatPKR(hi!)}`
    chips.push({ id: 'price', label, remove: () => ({ minPrice: undefined, maxPrice: undefined }) })
  }
  if (filters.inStock) chips.push({ id: 'stock', label: 'In stock', remove: () => ({ inStock: false }) })
  if (filters.rating) chips.push({ id: 'rating', label: `${filters.rating}★ & up`, remove: () => ({ rating: undefined }) })
  for (const [key, value] of Object.entries(filters.specs)) {
    const spec = facets?.specs.find((s) => s.key === key)
    const name = spec?.name ?? key.replace(/_/g, ' ')
    if ('values' in value) {
      for (const v of value.values) {
        const label = spec?.options.find((o) => o.value === v)?.label ?? v
        chips.push({
          id: `spec-${key}-${v}`,
          label: `${name}: ${label}`,
          remove: (f) => {
            const cur = f.specs[key]
            const rest = cur && 'values' in cur ? cur.values.filter((x) => x !== v) : []
            return { specs: rest.length ? { ...f.specs, [key]: { values: rest } } : withoutSpec(f, key) }
          },
        })
      }
    } else {
      const unit = spec?.unit ?? ''
      const range = value.min !== undefined && value.max !== undefined ? `${value.min}–${value.max}${unit}` : value.min !== undefined ? `≥ ${value.min}${unit}` : `≤ ${value.max}${unit}`
      chips.push({ id: `spec-${key}`, label: `${name}: ${range}`, remove: (f) => ({ specs: withoutSpec(f, key) }) })
    }
  }
  return chips
}

export function ActiveFilters({
  filters,
  facets,
  onRemove,
  onClearAll,
}: {
  filters: ShopFilters
  facets?: StoreFacets
  onRemove: (patch: (f: ShopFilters) => Partial<ShopFilters>) => void
  onClearAll: () => void
}) {
  const chips = buildChips(filters, facets)
  if (!chips.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Active filters" role="group" data-testid="active-filters">
      {chips.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => onRemove(c.remove)}
          aria-label={`Remove filter: ${c.label}`}
          data-testid="filter-chip"
          className="group inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-ember/30 bg-ember/10 pl-3 pr-2 text-xs text-bone transition-colors hover:border-ember/60 hover:bg-ember/20"
        >
          <span className="truncate">{c.label}</span>
          <X className="h-3.5 w-3.5 shrink-0 text-ember-soft transition-transform group-hover:rotate-90" aria-hidden />
        </button>
      ))}
      <button type="button" onClick={onClearAll} className="h-8 rounded-full px-2.5 text-xs text-mist underline-offset-4 hover:text-bone hover:underline">
        Clear all
      </button>
    </div>
  )
}
