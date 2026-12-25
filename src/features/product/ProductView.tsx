'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { motion } from 'motion/react'
import { ChevronRight, Minus, Plus, RotateCcw, ShieldCheck, ShoppingBag, Truck, Zap } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { ProductCard } from '../../components/store/ProductCard'
import { EASE, Stars } from '../../components/ui/primitives'
import { products as catalog } from '../../data/catalog'
import { lineFromVariant, MAX_PER_LINE, useBag } from '../bag/store'
import { brandHref, categoryHref } from '../../lib/shop-links'
import { useStore } from '../../lib/store'
import { useEarlySubmit } from '../../lib/use-early-submit'
import { formatPKR, type StoreProductDetail, type StoreVariant } from '../../shared'
import { Gallery } from './Gallery'
import { deliveryTerms } from '../../lib/delivery-copy'
import { useSiteContent } from '../../components/providers/SiteContent'
import {
  chipState,
  chooseOption,
  galleryImages,
  imageIndexFor,
  initialVariant,
  isModel3D,
  maxQuantity,
  optionGroups,
  specText,
  stockLine,
} from './variants'

const purchaseSchema = z.object({
  variantId: z.string().min(1, 'Choose an option'),
  quantity: z.number().int().min(1).max(MAX_PER_LINE),
})
type Purchase = z.infer<typeof purchaseSchema>

/** Keeps `?v=<sku>` in the address bar without a server round trip, so the choice survives reload and sharing. */
function writeSkuToUrl(sku: string) {
  const url = new URL(window.location.href)
  url.searchParams.set('v', sku)
  window.history.replaceState(window.history.state, '', url)
}

function PriceBlock({ v, big = true }: { v: StoreVariant | null; big?: boolean }) {
  if (!v) return null
  const save = v.compareAtPrice && v.compareAtPrice > v.price ? v.compareAtPrice - v.price : 0
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {/* Remounts on a new price so it slides in (no exit copy lingering beside it) */}
        <motion.span
            key={v.price}
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.35, ease: EASE }}
            className={`${big ? 'text-[2.4rem]' : 'text-xl'} font-medium leading-none tracking-[-0.03em]`}
            data-testid={big ? 'product-price' : undefined}
          >
            {formatPKR(v.price)}
          </motion.span>
        {save > 0 && (
          <span className={`${big ? 'text-base' : 'text-xs'} text-mist line-through`} data-testid={big ? 'product-compare' : undefined}>
            {formatPKR(v.compareAtPrice!)}
          </span>
        )}
      </p>
      {big && save > 0 && (
        <p className="mt-2 inline-flex rounded-full bg-ember/12 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-ember-fg" data-testid="product-savings">
          Save {formatPKR(save)} · {Math.round((save / v.compareAtPrice!) * 100)}% off
        </p>
      )}
    </div>
  )
}

function StockLine({ v }: { v: StoreVariant | null }) {
  const s = stockLine(v)
  const dot = s.tone === 'out' ? 'bg-mist/50' : s.tone === 'low' ? 'animate-pulse bg-peach' : 'bg-emerald-400'
  const text = s.tone === 'out' ? 'text-mist' : s.tone === 'low' ? 'text-peach' : 'text-bone/85'
  return (
    <p className={`flex items-center gap-2 text-sm ${text}`} data-testid="stock-line" data-tone={s.tone}>
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {s.text}
      {s.tone !== 'out' && <span className="text-mist">· ships within 48 hours</span>}
    </p>
  )
}

function QuantityStepper({ value, max, onChange, compact = false }: { value: number; max: number; onChange: (n: number) => void; compact?: boolean }) {
  const disabled = max === 0
  return (
    <div className={`flex items-center rounded-full border border-fg/10 ${compact ? 'h-11' : 'h-14'}`} role="group" aria-label="Quantity">
      <button type="button" onClick={() => onChange(value - 1)} disabled={disabled || value <= 1} aria-label="Decrease quantity" className="grid h-full w-11 place-items-center text-mist hover:text-bone disabled:opacity-30">
        <Minus className="h-4 w-4" />
      </button>
      <output className="w-7 text-center font-mono" aria-live="polite" data-testid="qty-value">
        {disabled ? 0 : value}
      </output>
      <button type="button" onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label="Increase quantity" className="grid h-full w-11 place-items-center text-mist hover:text-bone disabled:opacity-30">
        <Plus className="h-4 w-4" />
      </button>
    </div>
  )
}

export function ProductView({ product: p, initialSku }: { product: StoreProductDetail; initialSku?: string }) {
  const { toast, open } = useStore()
  const add = useBag((s) => s.add)
  const terms = deliveryTerms(useSiteContent('shipping'))
  const deliveryNote =
    terms.kind === 'over'
      ? `Free express delivery on orders over ${terms.amount}`
      : terms.kind === 'always'
        ? 'Free express delivery on every order'
        : `Express delivery for ${terms.fee}`
  const groups = useMemo(() => optionGroups(p.variants), [p.variants])
  const images = useMemo(() => galleryImages(p), [p])
  const start = initialVariant(p, initialSku)

  const { control, handleSubmit, setValue, getValues } = useForm<Purchase>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: { variantId: start?.id ?? '', quantity: 1 },
  })
  const variantId = useWatch({ control, name: 'variantId' })
  const variant = p.variants.find((v) => v.id === variantId) ?? null
  const max = maxQuantity(variant)

  // The shopper's own photo pick wins until they change variant; then the variant's photo takes over
  const [photo, setPhoto] = useState<{ variantId: string | null; index: number } | null>(null)
  const photoIndex = photo && photo.variantId === variantId ? photo.index : imageIndexFor(images, variant)

  const selectVariant = (v: StoreVariant) => {
    setValue('variantId', v.id)
    const q = getValues('quantity')
    const m = maxQuantity(v)
    if (m > 0 && q > m) setValue('quantity', m)
    if (m > 0 && q < 1) setValue('quantity', 1)
    writeSkuToUrl(v.sku)
  }

  const buyForm = useRef<HTMLFormElement>(null)
  useEarlySubmit(buyForm)

  const addToBag = (buyNow: boolean) =>
    handleSubmit(({ variantId: id, quantity }) => {
      const v = p.variants.find((x) => x.id === id)
      if (!v || !v.inStock) return
      const qty = Math.min(quantity, maxQuantity(v))
      const had = useBag.getState().lines.find((l) => l.variantId === v.id)?.quantity ?? 0
      const line = lineFromVariant(p, v)
      add(line, qty)
      if (had + qty > MAX_PER_LINE) toast({ title: 'Bag limit reached', body: `You can have up to ${MAX_PER_LINE} of each item, so your bag has ${MAX_PER_LINE}.` })
      else if (!buyNow) toast({ title: 'Added to bag', body: `${p.brand.name} ${p.name}${p.variants.length > 1 ? ` · ${v.name}` : ''}`, image: line.image ?? undefined })
      if (buyNow) open('cart')
    })()

  const catalogEntry = catalog.find((c) => c.id === p.slug)
  const body = catalogEntry?.finishes.find((f) => f.name === variant?.options.color)?.color ?? catalogEntry?.finishes[0]?.color ?? '#1c1c1f'
  const model = isModel3D(p.model3d) ? { kind: p.model3d, variant: p.variant3d ?? '', body } : null
  const soldOut = !variant?.inStock

  const addLabel = soldOut ? 'Out of stock' : 'Add to bag'

  return (
    <div className="mx-auto max-w-[1520px] section-pad pb-32 pt-28 lg:pb-24 lg:pt-32">
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-mist">
        <Link href="/" className="hover:text-bone">
          Home
        </Link>
        <ChevronRight className="h-3 w-3" />
        <Link href={categoryHref(p.category.slug)} className="hover:text-bone">
          {p.category.name}
        </Link>
        {p.subcategory.slug !== p.category.slug && (
          <>
            <ChevronRight className="h-3 w-3" />
            <Link href={categoryHref(p.category.slug, p.subcategory.slug)} className="hover:text-bone">
              {p.subcategory.name}
            </Link>
          </>
        )}
        <ChevronRight className="h-3 w-3" />
        <span className="truncate text-bone/70" aria-current="page">
          {p.name}
        </span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
        <Gallery images={images} index={photoIndex} onIndex={(i) => setPhoto({ variantId, index: i })} name={p.name} model={model} />

        <form
          ref={buyForm}
          onSubmit={(e) => {
            e.preventDefault()
            addToBag(false)
          }}
          aria-label="Buy this product"
          className="min-w-0"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Link href={brandHref(p.brand.slug)} className="tap-area rounded-full bg-fg/[0.05] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-bone/85 hover:text-ember-fg">
              {p.brand.name}
            </Link>
            {p.badge && <span className="rounded-full bg-bone px-2.5 py-1 font-mono text-[9px] font-medium uppercase tracking-wider text-ink">{p.badge}</span>}
          </div>
          <h1 className="mt-4 text-[clamp(2rem,4vw,3.2rem)] font-medium leading-[1.02] tracking-[-0.035em]" data-testid="product-name">
            {p.name}
          </h1>
          {p.reviewCount > 0 && (
            <p className="mt-3 flex items-center gap-2 text-sm text-mist">
              <Stars value={p.rating} size={13} /> <span className="text-bone">{p.rating.toFixed(1)}</span> · {p.reviewCount.toLocaleString('en-US')} reviews
            </p>
          )}
          <p className="mt-4 max-w-[560px] leading-relaxed text-bone/65">{p.blurb}</p>

          <div className="mt-7">
            <PriceBlock v={variant} />
          </div>
          <div className="mt-4">
            <StockLine v={variant} />
          </div>

          {groups.map((g) => (
            <fieldset key={g.key} className="mt-7">
              <legend className="mb-2.5 text-xs text-mist">
                {g.label} · <span className="text-bone">{variant?.options[g.key] ?? '—'}</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {g.values.map((value) => {
                  const state = variant ? chipState(p.variants, groups, variant, g.key, value) : 'unavailable'
                  return (
                    <button
                      key={value}
                      type="button"
                      disabled={state === 'unavailable'}
                      aria-pressed={state === 'selected'}
                      onClick={() => {
                        if (!variant) return
                        const next = chooseOption(p.variants, groups, variant, g.key, value)
                        if (next) selectVariant(next)
                      }}
                      title={state === 'unavailable' ? 'Not available with your other choices' : state === 'soldout' ? 'Sold out' : undefined}
                      className={`relative h-11 rounded-full border px-4 text-sm transition-colors disabled:cursor-not-allowed disabled:border-fg/[0.05] disabled:text-mist/40 disabled:line-through ${
                        state === 'selected' ? 'border-ember bg-ember/10 text-bone' : 'border-fg/10 text-bone/80 hover:border-fg/25'
                      } ${state === 'soldout' ? 'text-mist' : ''}`}
                      data-testid={`option-${g.key}`}
                      data-state={state}
                    >
                      {value}
                      {state === 'soldout' && <span className="ml-1.5 font-mono text-[9px] uppercase text-mist">sold out</span>}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          ))}

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Controller
              control={control}
              name="quantity"
              render={({ field }) => <QuantityStepper value={field.value} max={max} onChange={(n) => field.onChange(Math.max(1, Math.min(max, n)))} />}
            />
            <button
              type="submit"
              disabled={soldOut}
              className="flex h-14 min-w-[180px] flex-1 items-center justify-center gap-2 rounded-full bg-ember font-medium text-night transition-colors hover:bg-ember-hi disabled:cursor-not-allowed disabled:bg-fg/10 disabled:text-mist"
              data-cursor="hover"
              data-testid="add-to-bag"
            >
              <ShoppingBag className="h-4 w-4" /> {addLabel}
            </button>
            <button
              type="button"
              onClick={() => addToBag(true)}
              disabled={soldOut}
              className="flex h-14 items-center justify-center gap-2 rounded-full border border-fg/15 px-6 font-medium text-bone transition-colors hover:border-fg/30 hover:bg-fg/5 disabled:cursor-not-allowed disabled:opacity-40 max-sm:flex-1"
              data-testid="buy-now"
            >
              <Zap className="h-4 w-4 text-ember-fg" /> Buy now
            </button>
          </div>
          {max > 0 && max < MAX_PER_LINE && <p className="mt-2 text-xs text-mist">Up to {max} per order while stock lasts.</p>}

          <ul className="mt-8 grid gap-2.5 rounded-2xl border border-fg/[0.06] bg-fg/[0.02] p-4 text-sm text-bone/75" data-testid="delivery-notes">
            <li className="flex gap-3">
              <Truck className="mt-0.5 h-4 w-4 shrink-0 text-ember-fg" /> {deliveryNote} · insured, 48 hours in major cities
            </li>
            <li className="flex gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ember-fg" /> 2-year Noctis warranty on top of the maker&apos;s cover
            </li>
            <li className="flex gap-3">
              <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-ember-fg" /> 30-day free returns, picked up from your door
            </li>
          </ul>
        </form>
      </div>

      <div className="mt-20 grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <section aria-labelledby="specs-title">
          <h2 id="specs-title" className="text-2xl font-medium tracking-tight">
            Specifications
          </h2>
          {p.specs.length ? (
            <dl className="mt-5 divide-y divide-fg/[0.06] overflow-hidden rounded-2xl border border-fg/[0.07]" data-testid="specs">
              {p.specs.map((s) => (
                <div key={s.key} className="grid grid-cols-[minmax(110px,0.8fr)_1.4fr] gap-4 bg-fg/[0.015] px-4 py-3 text-sm">
                  <dt className="text-mist">{s.name}</dt>
                  <dd className="text-bone/90">{specText(s)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-4 text-sm text-mist">Full specifications are on their way.</p>
          )}
        </section>
        <section aria-labelledby="about-title">
          <h2 id="about-title" className="text-2xl font-medium tracking-tight">
            About this {p.category.name.toLowerCase().replace(/s$/, '')}
          </h2>
          <div className="mt-5 space-y-4 leading-relaxed text-bone/70" data-testid="description">
            {(p.description ?? p.blurb)
              .split(/\n\s*\n/)
              .filter(Boolean)
              .map((para, i) => (
                <p key={i}>{para}</p>
              ))}
          </div>
        </section>
      </div>

      {p.related.length > 0 && (
        <section aria-labelledby="related-title" className="mt-24">
          <div className="flex items-end justify-between gap-4">
            <h2 id="related-title" className="text-2xl font-medium tracking-tight">
              You might also like
            </h2>
            <Link href={categoryHref(p.category.slug, p.subcategory.slug)} className="tap-area text-sm text-mist hover:text-bone">
              See all {p.subcategory.name}
            </Link>
          </div>
          <div className="no-scrollbar -mx-4 mt-6 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:-mx-[4vw] sm:px-[4vw] lg:mx-0 lg:px-0" data-testid="related">
            {p.related.map((r) => (
              <div key={r.slug} className="w-[78vw] max-w-[320px] shrink-0 snap-start sm:w-[300px]">
                <ProductCard product={r} sizes="320px" />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Mobile: price and the main action stay under the thumb */}
      <div className="fixed inset-x-3 bottom-3 z-40 flex items-center gap-3 rounded-full border border-fg/10 bg-ink/85 p-1.5 pl-5 shadow-[0_20px_60px_-10px_color-mix(in_srgb,var(--shade)_90%,transparent)] backdrop-blur-xl lg:hidden" data-testid="sticky-bar">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-mist">{variant?.name ?? p.name}</p>
          {variant && <p className="font-mono text-sm">{formatPKR(variant.price)}</p>}
        </div>
        <button
          type="button"
          onClick={() => addToBag(false)}
          disabled={soldOut}
          className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-ember px-5 text-sm font-medium text-night disabled:bg-fg/10 disabled:text-mist"
          data-testid="sticky-add"
        >
          <ShoppingBag className="h-4 w-4" /> {addLabel}
        </button>
      </div>
    </div>
  )
}
