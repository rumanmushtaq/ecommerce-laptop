'use client'

import { Check, ShoppingBag } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useBag } from '../../features/bag/store'
import { BLANK_IMAGE, useNear } from '../../lib/useNear'
import { formatPKR, type StoreProductCard } from '../../shared'
import { Stars } from '../ui/primitives'

/** Warm studio lights, picked per product so neighbouring cards differ but a product always looks the same. */
const GLOWS = ['#ff7a1a', '#ffb020', '#d4d4d8', '#ff6a3d', '#c9c9cf', '#e8a25e', '#ffc98a', '#ff8c42', '#ffb35c']
export function glowFor(slug: string) {
  let h = 0
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0
  return GLOWS[h % GLOWS.length]
}

// Landing renders ship an 800w copy next to the full-size one; anything else is used as is
const srcSetFor = (src: string) => (src.startsWith('/renders/') && src.endsWith('.webp') ? `${src.replace(/\.webp$/, '-800.webp')} 800w, ${src} 1400w` : undefined)

const DEFAULT_SIZES = '(min-width: 1440px) 20vw, (min-width: 1024px) 26vw, (min-width: 640px) 46vw, 92vw'

/** The saved bag may load lazily (skipHydration); make sure it is in memory before adding, or the save would overwrite it. */
function ensureBagLoaded() {
  const persist = useBag.persist
  if (persist && !persist.hasHydrated()) void persist.rehydrate()
}

export interface ProductCardProps {
  product: StoreProductCard
  /** above the fold: load the image eagerly at high priority */
  priority?: boolean
  /** `sizes` for the product shot; defaults to the shop grid's columns */
  sizes?: string
  className?: string
}

/**
 * Storefront product card: shot (second photo on hover), brand, name, headline specs, rating, price with
 * compare-at, stock badges and one-click "Add to bag" of the default variant. The whole card links to
 * /product/<slug>. Fixed-height sections keep every card in a row the same height (the shop grid relies on it).
 */
export function ProductCard({ product: p, priority = false, sizes = DEFAULT_SIZES, className = '' }: ProductCardProps) {
  const add = useBag((s) => s.add)
  const [added, setAdded] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  // The photo downloads when the card comes into view; the second one only when someone points at the card
  const shot = useRef<HTMLDivElement>(null)
  const near = useNear(shot, priority)
  const [hovered, setHovered] = useState(false)
  const [hoverReady, setHoverReady] = useState(false)

  const glow = glowFor(p.slug)
  const save = p.compareAtPrice && p.compareAtPrice > p.price ? p.compareAtPrice - p.price : 0
  const label = `${p.brand.name} ${p.name}`

  const onAdd = () => {
    if (!p.inStock) return
    ensureBagLoaded()
    add({
      variantId: p.defaultVariantId,
      slug: p.slug,
      productName: p.name,
      variantName: p.highlights.slice(0, 3).join(' · ') || 'Standard',
      sku: '',
      image: p.image,
      price: p.price,
      compareAtPrice: p.compareAtPrice,
    })
    setAdded(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setAdded(false), 1800)
  }

  return (
    <article
      data-testid="product-card"
      data-slug={p.slug}
      onPointerEnter={() => setHovered(true)}
      className={`spotlight group relative flex h-full flex-col rounded-[26px] border border-transparent p-2.5 transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(.16,1,.3,1)] hover:-translate-y-1.5 ${className}`}
      style={{
        background: `linear-gradient(180deg, var(--card-top), var(--card-bot)) padding-box, linear-gradient(150deg, ${glow}aa, color-mix(in srgb, var(--c-fg) 6%, transparent) 42%, ${glow}44) border-box`,
        boxShadow: `0 30px 70px -50px ${glow}`,
      }}
    >
      <span aria-hidden className="holo-edge" />

      {/* Product shot on a colour-lit stage */}
      <div
        ref={shot}
        className="relative aspect-[4/3] overflow-hidden rounded-[20px]"
        style={{ background: `radial-gradient(120% 85% at 50% -5%, ${glow}e6 0%, ${glow}70 34%, transparent 72%), linear-gradient(175deg, ${glow}4d, var(--card-top) 84%)` }}
      >
        <span aria-hidden className="pointer-events-none absolute inset-0 opacity-20 [background-image:radial-gradient(rgba(255,255,255,0.55)_1px,transparent_1px)] [background-size:14px_14px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -translate-x-[130%] skew-x-[-18deg] bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-[1100ms] ease-out group-hover:translate-x-[420%]" />
        {p.image ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={near ? p.image : BLANK_IMAGE}
              srcSet={near ? srcSetFor(p.image) : undefined}
              sizes={sizes}
              alt={label}
              fetchPriority={priority ? 'high' : 'auto'}
              decoding="async"
              draggable={false}
              className={`absolute inset-0 h-full w-full object-contain p-3 drop-shadow-[0_18px_24px_color-mix(in_srgb,var(--shade)_45%,transparent)] transition-[transform,opacity] duration-700 ease-[cubic-bezier(.16,1,.3,1)] group-hover:-translate-y-2 group-hover:scale-[1.05] ${hoverReady ? 'group-hover:opacity-0' : ''}`}
            />
            {hovered && p.hoverImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.hoverImage}
                srcSet={srcSetFor(p.hoverImage)}
                sizes={sizes}
                alt=""
                aria-hidden
                decoding="async"
                draggable={false}
                onLoad={() => setHoverReady(true)}
                className={`absolute inset-0 h-full w-full object-contain p-3 opacity-0 drop-shadow-[0_18px_24px_color-mix(in_srgb,var(--shade)_45%,transparent)] transition-[transform,opacity] duration-700 ease-[cubic-bezier(.16,1,.3,1)] group-hover:-translate-y-2 group-hover:scale-[1.05] ${hoverReady ? 'group-hover:opacity-100' : ''}`}
              />
            )}
          </>
        ) : (
          <span className="absolute inset-0 grid place-items-center font-mono text-[10px] uppercase tracking-[0.2em] text-fg/50">{p.brand.name}</span>
        )}
        <div className="absolute inset-x-2.5 top-2.5 flex flex-wrap items-start gap-1.5">
          {p.badge && <span className="rounded-full bg-bone px-2 py-1 font-mono text-[9px] font-medium uppercase tracking-wider text-ink">{p.badge}</span>}
          {!p.inStock ? (
            <span data-testid="badge-out" className="rounded-full bg-ink/80 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-bone">
              Out of stock
            </span>
          ) : p.lowStock ? (
            <span data-testid="badge-low" className="rounded-full bg-ink/70 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-peach">
              Only {p.lowStock} left
            </span>
          ) : null}
        </div>
      </div>

      {/* Details: fixed-height rows so a row of cards lines up */}
      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3.5">
        <p className="truncate font-mono text-[10px] uppercase tracking-[0.18em] text-mist">{p.brand.name}</p>
        <h3 className="mt-1 line-clamp-2 min-h-[2.6em] text-[15px] font-medium leading-[1.3] tracking-[-0.01em]">
          {/* Stretched link: the whole card opens the product, the bag button sits above it */}
          <Link href={`/product/${p.slug}`} className="outline-none before:absolute before:inset-0 before:z-0 before:rounded-[26px] focus-visible:before:outline focus-visible:before:outline-2 focus-visible:before:outline-ember">
            {p.name}
          </Link>
        </h3>
        <ul className="mt-2 flex h-[22px] flex-wrap gap-1 overflow-hidden" aria-label="Highlights">
          {p.highlights.map((h) => (
            <li key={h} className="rounded-md border border-fg/[0.07] bg-fg/[0.03] px-1.5 py-0.5 text-[11px] leading-4 text-bone/75">
              {h}
            </li>
          ))}
        </ul>
        <p className="mt-2.5 flex h-4 items-center gap-1.5 text-xs text-mist">
          {p.reviewCount > 0 ? (
            <>
              <Stars value={p.rating} size={12} />
              <span className="text-bone">{p.rating.toFixed(1)}</span>
              <span>({p.reviewCount.toLocaleString('en-US')})</span>
            </>
          ) : (
            <span>No reviews yet</span>
          )}
        </p>
        <div className="mt-auto pt-3">
          <p className="flex flex-wrap items-baseline gap-x-2" data-testid="card-price">
            <span className="text-lg font-medium tracking-tight">{formatPKR(p.price)}</span>
            {save > 0 && <span className="text-xs text-mist line-through">{formatPKR(p.compareAtPrice!)}</span>}
          </p>
          <p className="h-4 font-mono text-[10px] uppercase tracking-wider text-ember-fg">{save > 0 ? `Save ${formatPKR(save)}` : ''}</p>
          <button
            type="button"
            onClick={onAdd}
            disabled={!p.inStock}
            aria-label={p.inStock ? `Add ${label} to bag` : `${label} is out of stock`}
            className={`relative z-10 mt-2.5 flex h-10 w-full items-center justify-center gap-2 rounded-full text-sm font-medium transition-colors disabled:cursor-not-allowed ${
              !p.inStock ? 'bg-fg/[0.06] text-mist' : added ? 'bg-emerald-400 text-night' : 'bg-bone text-ink hover:bg-ember hover:text-night'
            }`}
          >
            {!p.inStock ? (
              'Sold out'
            ) : added ? (
              <>
                <Check className="h-4 w-4" aria-hidden /> Added
              </>
            ) : (
              <>
                <ShoppingBag className="h-4 w-4" aria-hidden /> Add to bag
              </>
            )}
          </button>
          <span className="sr-only" role="status" aria-live="polite">
            {added ? `${label} added to bag` : ''}
          </span>
        </div>
      </div>
    </article>
  )
}

/** Same footprint as ProductCard, for loading states (no layout shift when real cards arrive). */
export function ProductCardSkeleton({ className = '' }: { className?: string }) {
  return (
    <div data-testid="product-card-skeleton" aria-hidden className={`flex h-full flex-col rounded-[26px] border border-fg/[0.06] bg-coal p-2.5 ${className}`}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-[20px] bg-fg/[0.04]">
        <span className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-fg/[0.06] to-transparent" />
      </div>
      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3.5">
        <span className="h-3 w-16 rounded bg-fg/[0.06]" />
        <span className="mt-2 h-[2.6em] w-4/5 rounded bg-fg/[0.06] text-[15px]" />
        <span className="mt-2 h-[22px] w-3/5 rounded bg-fg/[0.04]" />
        <span className="mt-2.5 h-4 w-24 rounded bg-fg/[0.04]" />
        <div className="mt-auto pt-3">
          <span className="block h-7 w-28 rounded bg-fg/[0.06]" />
          <span className="mt-0 block h-4" />
          <span className="mt-2.5 block h-10 w-full rounded-full bg-fg/[0.06]" />
        </div>
      </div>
    </div>
  )
}
