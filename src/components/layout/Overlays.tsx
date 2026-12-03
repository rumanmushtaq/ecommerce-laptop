'use client'

import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, ArrowRight, ArrowUpRight, Heart, Lock, Minus, Plus, Search, ShoppingBag, Tag, Trash2, User, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { categories, formatPrice, products } from '../../data/catalog'
import { bagCount, bagSubtotal, describeChanges, hasChanges, MAX_PER_LINE, useAddBySlug, useBag, useBagQuote, type BagLine } from '../../features/bag'
import { SUGGEST_MIN_CHARS, useSuggest, type SuggestItem } from '../../features/search'
import { scrollToId } from '../../lib/hooks'
import { productHref, shopHref } from '../../lib/shop-links'
import { firstName, useSessionCustomer } from '../../lib/session'
import { useStore } from '../../lib/store'
import { encodeShopFilters, formatPKR } from '../../shared'
import { EASE, Logo } from '../ui/primitives'
import { LazyImage } from '../ui/LazyImage'
import { useSiteContent } from '../providers/SiteContent'
import { ThemeToggle } from '../ui/ThemeToggle'

function useEscape(active: boolean, close: () => void) {
  useEffect(() => {
    if (!active) return
    const on = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [active, close])
}

const Backdrop = ({ onClick }: { onClick: () => void }) => (
  <motion.div
    className="fixed inset-0 z-[70] bg-scrim/60 backdrop-blur-sm"
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    onClick={onClick}
  />
)

/** Product photo, or a quiet bag glyph when the product has none. */
function Thumb({ src, className, sizes }: { src: string | null; className: string; sizes: string }) {
  if (!src)
    return (
      <span className={`grid place-items-center ${className}`}>
        <ShoppingBag className="h-5 w-5 text-mist" />
      </span>
    )
  return <LazyImage src={src} alt="" sizes={sizes} className={className} imgClassName="scale-125" />
}

/* ------------------------------------------------------------------ */
/* Bag + wishlist drawer                                               */
/* ------------------------------------------------------------------ */

function BagRow({ line, max, onNavigate }: { line: BagLine; max: number; onNavigate: () => void }) {
  const setQuantity = useBag((s) => s.setQuantity)
  const remove = useBag((s) => s.remove)
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40, transition: { duration: 0.25 } }}
      transition={{ duration: 0.5, ease: EASE }}
      className="flex gap-4 border-b border-fg/[0.06] py-5"
      data-testid="bag-line"
      data-variant={line.variantId}
    >
      <Link href={productHref(line.slug)} onClick={onNavigate} prefetch={false} className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-fg/[0.03]" tabIndex={-1} aria-hidden>
        <Thumb src={line.image} sizes="96px" className="h-full w-full" />
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={productHref(line.slug)} onClick={onNavigate} prefetch={false} className="block truncate text-sm font-medium hover:text-ember-fg pointer-coarse:-my-2.5 pointer-coarse:py-2.5" data-testid="bag-line-name">
          {line.productName}
        </Link>
        <p className="truncate text-xs text-ember-fg">{line.variantName}</p>
        <p className="mt-0.5 font-mono text-[11px] text-mist" data-testid="bag-line-unit">
          {formatPKR(line.price)}
          {line.compareAtPrice && line.compareAtPrice > line.price && <span className="ml-1.5 line-through">{formatPKR(line.compareAtPrice)}</span>}
        </p>
        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center rounded-full border border-fg/10" role="group" aria-label={`Quantity of ${line.productName}`}>
            <button
              onClick={() => setQuantity(line.variantId, line.quantity - 1)}
              disabled={line.quantity <= 1}
              aria-label="Decrease quantity"
              className="grid h-8 w-8 place-items-center text-mist hover:text-bone disabled:opacity-30 pointer-coarse:h-10 pointer-coarse:w-10"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <motion.span key={line.quantity} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="w-5 text-center font-mono text-sm" data-testid="bag-line-qty">
              {line.quantity}
            </motion.span>
            <button
              onClick={() => setQuantity(line.variantId, line.quantity + 1)}
              disabled={line.quantity >= max}
              aria-label="Increase quantity"
              className="grid h-8 w-8 place-items-center text-mist hover:text-bone disabled:opacity-30 pointer-coarse:h-10 pointer-coarse:w-10"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="font-mono text-sm" data-testid="bag-line-total">
            {formatPKR(line.price * line.quantity)}
          </p>
        </div>
      </div>
      <button onClick={() => remove(line.variantId)} aria-label={`Remove ${line.productName}`} className="-m-2 grid h-10 w-10 shrink-0 place-items-center self-start text-mist hover:text-plasma">
        <Trash2 className="h-4 w-4" />
      </button>
    </motion.div>
  )
}

function WishRow({ id }: { id: string }) {
  const { toggleWish } = useStore()
  const addBySlug = useAddBySlug()
  const p = products.find((x) => x.id === id)
  if (!p) return null
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40, transition: { duration: 0.25 } }}
      transition={{ duration: 0.5, ease: EASE }}
      className="flex gap-4 border-b border-fg/[0.06] py-5"
    >
      <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-fg/[0.03]">
        <LazyImage src={p.image} alt="" sizes="96px" className="h-full w-full" imgClassName="scale-125" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[10px] uppercase tracking-wider text-mist">{p.brand}</p>
        <Link href={productHref(p.id)} prefetch={false} className="block truncate text-sm font-medium hover:text-ember-fg">
          {p.name}
        </Link>
        <div className="mt-3 flex items-center justify-between">
          <p className="font-mono text-sm">{formatPrice(p.price)}</p>
          <button
            onClick={() => addBySlug.mutate({ slug: p.id, label: p.name }, { onSuccess: () => toggleWish(p) })}
            disabled={addBySlug.isPending}
            className="flex items-center gap-1.5 rounded-full bg-bone px-3 py-1.5 text-xs font-medium text-ink hover:bg-bone-hi disabled:opacity-70 pointer-coarse:h-10 pointer-coarse:px-4"
          >
            <ShoppingBag className="h-3.5 w-3.5" /> Move to bag
          </button>
        </div>
      </div>
      <button onClick={() => toggleWish(p)} aria-label={`Remove ${p.name} from wishlist`} className="-m-2 grid h-10 w-10 shrink-0 place-items-center self-start text-mist hover:text-plasma">
        <X className="h-4 w-4" />
      </button>
    </motion.div>
  )
}

export function BagDrawer() {
  const { panel, close, open, wishlist } = useStore()
  const router = useRouter()
  const lines = useBag((s) => s.lines)
  const count = bagCount(lines)
  const subtotal = bagSubtotal(lines)
  const visible = panel === 'cart' || panel === 'wishlist'
  const quote = useBagQuote()
  const { mutate: requestQuote, reset: resetQuote } = quote
  useEscape(visible, close)

  // Re-price the bag every time it opens: prices, stock and availability may have changed since the shopper added things
  const bagOpen = panel === 'cart'
  useEffect(() => {
    if (!bagOpen) return
    const current = useBag.getState().lines
    if (current.length) requestQuote(current)
    return () => resetQuote()
  }, [bagOpen, requestQuote, resetQuote])

  const available = useMemo(() => new Map(quote.data?.quote.lines.map((q) => [q.variantId, q.available]) ?? []), [quote.data])
  const changes = quote.data?.changes
  // Admin-set delivery terms; freeOver 0 = never free (no progress bar), a 0 flat fee = always free (nothing to unlock)
  const { flatFee, freeOver } = useSiteContent('shipping')
  const showFreeShipping = freeOver > 0 && flatFee > 0
  const freeShipLeft = Math.max(0, freeOver - subtotal)
  const wished = wishlist.filter((id) => products.some((p) => p.id === id))

  const checkout = () => {
    close()
    router.push('/checkout')
  }

  return (
    <AnimatePresence>
      {visible && (
        <>
          <Backdrop onClick={close} />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={panel === 'cart' ? 'Shopping bag' : 'Wishlist'}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.6, ease: EASE }}
            className="fixed inset-y-0 right-0 z-[80] flex w-full max-w-[460px] flex-col border-l border-fg/[0.07] bg-coal/95 backdrop-blur-2xl light:bg-coal"
          >
            <div className="flex items-center justify-between px-6 pb-4 pt-6">
              <div className="flex gap-1 rounded-full bg-fg/[0.04] p-1">
                {(['cart', 'wishlist'] as const).map((tab) => (
                  <button key={tab} onClick={() => open(tab)} className="relative rounded-full px-4 py-1.5 text-sm pointer-coarse:py-2.5" data-cursor="hover">
                    {panel === tab && (
                      <motion.span layoutId="drawer-tab" className="absolute inset-0 rounded-full bg-fg/10" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />
                    )}
                    <span className={`relative ${panel === tab ? 'text-bone' : 'text-mist'}`}>
                      {tab === 'cart' ? `Bag (${count})` : `Wishlist (${wished.length})`}
                    </span>
                  </button>
                ))}
              </div>
              <button onClick={close} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full hover:bg-fg/10" data-cursor="hover">
                <X className="h-5 w-5" />
              </button>
            </div>

            {panel === 'cart' && hasChanges(changes) && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                role="status"
                data-testid="bag-notice"
                className="mx-6 mb-2 flex gap-3 rounded-2xl border border-peach/25 bg-peach/[0.07] p-3.5 text-xs leading-relaxed text-bone/85"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-peach" />
                <div>
                  <p className="font-medium text-bone">We updated your bag</p>
                  {describeChanges(changes).map((t) => (
                    <p key={t}>{t}</p>
                  ))}
                </div>
              </motion.div>
            )}

            {panel === 'cart' && lines.length > 0 && showFreeShipping && (
              <div className="mx-6 mb-2 rounded-2xl bg-fg/[0.03] p-3.5" data-testid="free-shipping">
                <p className="text-xs text-mist">
                  {freeShipLeft > 0 ? (
                    <>
                      Add <span className="text-bone">{formatPKR(freeShipLeft)}</span> more for free express delivery
                    </>
                  ) : (
                    <span className="text-bone">You unlocked free 48h express delivery ✦</span>
                  )}
                </p>
                <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-fg/[0.06]">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-ember to-ember-soft"
                    animate={{ width: `${Math.min(100, (subtotal / freeOver) * 100)}%` }}
                    transition={{ duration: 0.8, ease: EASE }}
                  />
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-6 py-2" data-lenis-prevent>
              <AnimatePresence mode="popLayout" initial={false}>
                {panel === 'cart' &&
                  lines.map((l) => <BagRow key={l.variantId} line={l} max={Math.max(1, Math.min(MAX_PER_LINE, available.get(l.variantId) ?? MAX_PER_LINE))} onNavigate={close} />)}
                {panel === 'wishlist' && wished.map((id) => <WishRow key={id} id={id} />)}
              </AnimatePresence>

              {((panel === 'cart' && lines.length === 0) || (panel === 'wishlist' && wished.length === 0)) && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center py-20 text-center">
                  <div className="grid h-16 w-16 place-items-center rounded-full border border-fg/10">
                    {panel === 'cart' ? <ShoppingBag className="h-6 w-6 text-mist" /> : <Heart className="h-6 w-6 text-mist" />}
                  </div>
                  <p className="mt-5 font-serif text-3xl italic">{panel === 'cart' ? 'Your bag is empty' : 'Nothing saved yet'}</p>
                  <p className="mt-2 max-w-[260px] text-sm text-mist">
                    {panel === 'cart' ? 'The right machine is a scroll away.' : 'Tap the heart on any laptop to keep it here.'}
                  </p>
                  <button
                    onClick={() => {
                      close()
                      router.push('/shop')
                    }}
                    className="mt-6 flex items-center gap-2 rounded-full border border-fg/15 px-5 py-2.5 text-sm hover:bg-fg/5"
                  >
                    Browse the store <ArrowRight className="h-4 w-4" />
                  </button>
                </motion.div>
              )}
            </div>

            {panel === 'cart' && lines.length > 0 && (
              <div className="border-t border-fg/[0.07] px-6 pb-6 pt-5">
                <div className="flex justify-between text-sm text-mist">
                  <span>Subtotal</span>
                  <span className="font-mono text-bone" data-testid="bag-subtotal">
                    {formatPKR(subtotal)}
                  </span>
                </div>
                <div className="mt-1.5 flex justify-between text-sm text-mist">
                  <span>Express delivery</span>
                  <span className="font-mono">{freeShipLeft > 0 ? 'Calculated at checkout' : 'Free'}</span>
                </div>
                <button
                  onClick={checkout}
                  className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-ember font-medium text-night transition-colors hover:bg-ember-hi"
                  data-cursor="hover"
                >
                  <Lock className="h-4 w-4" />
                  Checkout · {formatPKR(subtotal)}
                </button>
                <p className="mt-3 text-center text-[11px] text-mist max-sm:text-xs">Prices confirmed at checkout · 30-day returns · 2-year warranty</p>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

/* ------------------------------------------------------------------ */
/* Command-palette style search                                        */
/* ------------------------------------------------------------------ */

const popular = ['OLED', 'RTX 5080', 'MacBook', 'ThinkPad', 'Monitor', 'Keyboard']

interface PaletteItem {
  key: string
  href: string
  kind: SuggestItem['kind'] | 'search'
  label: string
  detail?: string | null
  image?: string | null
  price?: number | null
}

/** Suggestions (already linked by the search feature) plus a last "search everything" row. */
function paletteItems(q: string, suggested: SuggestItem[]): PaletteItem[] {
  return [
    ...suggested.map((s) => ({ key: s.id, href: s.href, kind: s.kind, label: s.label, detail: s.detail, image: s.image, price: s.price })),
    { key: 'search', href: `/shop?${encodeShopFilters({ q })}`, kind: 'search' as const, label: `Search all for “${q}”` },
  ]
}

export function SearchOverlay() {
  const { panel, close } = useStore()
  const router = useRouter()
  const visible = panel === 'search'
  const [q, setQ] = useState('')
  // -1 = nothing highlighted: Enter searches the whole store
  const [active, setActive] = useState(-1)
  const input = useRef<HTMLInputElement>(null)
  useEscape(visible, close)

  useEffect(() => {
    if (visible) {
      setQ('')
      setActive(-1)
      setTimeout(() => input.current?.focus(), 80)
    }
  }, [visible])

  const term = q.trim()
  const suggest = useSuggest(q, { enabled: visible })
  const items = useMemo(() => (term.length >= SUGGEST_MIN_CHARS ? paletteItems(term, suggest.items) : []), [term, suggest.items])

  const go = (href: string) => {
    close()
    router.push(href)
  }
  const submit = () => {
    if (active >= 0 && items[active]) go(items[active].href)
    else if (term) go(`/shop?${encodeShopFilters({ q: term })}`)
  }

  const groups: { kind: PaletteItem['kind']; title: string }[] = [
    { kind: 'product', title: 'Products' },
    { kind: 'category', title: 'Categories' },
    { kind: 'brand', title: 'Brands' },
    { kind: 'search', title: '' },
  ]

  return (
    <AnimatePresence>
      {visible && (
        <>
          <Backdrop onClick={close} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search the store"
            initial={{ opacity: 0, y: -20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="fixed inset-x-3 top-[10vh] z-[80] mx-auto max-w-[640px] overflow-hidden rounded-3xl border border-fg/10 bg-coal/95 shadow-[0_60px_160px_-40px_color-mix(in_srgb,var(--shade)_100%,transparent)] backdrop-blur-2xl"
          >
            <form
              className="flex items-center gap-3 border-b border-fg/[0.07] px-5"
              role="search"
              onSubmit={(e) => {
                e.preventDefault()
                submit()
              }}
            >
              <Search className="h-5 w-5 text-mist" />
              <input
                ref={input}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setActive(-1)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setActive((a) => Math.min(a + 1, items.length - 1))
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setActive((a) => Math.max(a - 1, -1))
                  }
                }}
                placeholder="Search laptops, brands, GPUs…"
                aria-label="Search the store"
                aria-controls="search-results"
                aria-activedescendant={active >= 0 ? `search-opt-${active}` : undefined}
                className="h-16 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-mist/60"
                maxLength={100}
                enterKeyHint="search"
              />
              <button type="button" onClick={close} className="rounded-md bg-fg/[0.06] px-2 py-1 font-mono text-[10px] text-mist hover:text-bone pointer-coarse:h-10 pointer-coarse:rounded-full pointer-coarse:px-3">
                ESC
              </button>
            </form>
            <div className="flex flex-wrap gap-2 px-5 pt-4">
              {popular.map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    setQ(s)
                    setActive(-1)
                    input.current?.focus()
                  }}
                  className={`rounded-full border px-3 py-1 text-xs transition-colors pointer-coarse:px-3.5 pointer-coarse:py-3 ${q === s ? 'border-ember text-ember-fg' : 'border-fg/10 text-mist hover:border-fg/25 hover:text-bone'}`}
                >
                  {s}
                </button>
              ))}
            </div>
            <ul id="search-results" className="max-h-[55vh] overflow-y-auto p-3" role="listbox" aria-label="Suggestions" data-lenis-prevent>
              {term.length < SUGGEST_MIN_CHARS && <li className="px-3 py-8 text-center text-sm text-mist">Type at least two letters, or pick a popular search.</li>}
              {term.length >= SUGGEST_MIN_CHARS && suggest.isError && (
                <li className="px-3 py-6 text-center text-sm text-mist">Suggestions are taking a break. Press Enter to search the whole store.</li>
              )}
              {groups.map(({ kind, title }) => {
                const inGroup = items.map((it, i) => ({ it, i })).filter(({ it }) => it.kind === kind)
                if (!inGroup.length) return null
                return (
                  <li key={kind} role="presentation">
                    {title && <p className="px-3 pb-1 pt-3 font-mono text-[10px] uppercase tracking-[0.18em] text-mist">{title}</p>}
                    <ul role="presentation">
                      {inGroup.map(({ it, i }) => (
                        <li key={it.key} id={`search-opt-${i}`} role="option" aria-selected={i === active}>
                          <button
                            onMouseEnter={() => setActive(i)}
                            onClick={() => go(it.href)}
                            className="relative flex w-full items-center gap-4 rounded-2xl p-2.5 text-left"
                            data-testid={`suggest-${it.kind}`}
                          >
                            {i === active && <motion.span layoutId="search-active" className="absolute inset-0 rounded-2xl bg-fg/[0.06]" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                            {it.kind === 'product' ? (
                              <Thumb src={it.image ?? null} sizes="64px" className="relative h-12 w-16 shrink-0" />
                            ) : (
                              <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-fg/[0.05]">
                                {it.kind === 'search' ? <Search className="h-4 w-4 text-ember-fg" /> : it.kind === 'brand' ? <Tag className="h-4 w-4 text-mist" /> : <ArrowUpRight className="h-4 w-4 text-mist" />}
                              </span>
                            )}
                            <span className="relative min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">{it.label}</span>
                              {it.detail && <span className="block font-mono text-[10px] uppercase tracking-wider text-mist">{it.detail}</span>}
                            </span>
                            {it.price != null && <span className="relative font-mono text-sm">{formatPKR(it.price)}</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </li>
                )
              })}
              {term.length >= SUGGEST_MIN_CHARS && !suggest.isFetching && suggest.data && items.length === 1 && (
                <li className="px-3 pb-2 pt-1 text-center text-xs text-mist" role="presentation">
                  No quick matches for “{term}”. Press Enter to search everything.
                </li>
              )}
            </ul>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

/* ------------------------------------------------------------------ */
/* Mobile menu                                                         */
/* ------------------------------------------------------------------ */

export function MobileMenu() {
  const { panel, close, open, wishlist } = useStore()
  const router = useRouter()
  const customer = useSessionCustomer((s) => s.customer)
  const visible = panel === 'menu'
  useEscape(visible, close)
  const nav = (id: string) => {
    close()
    setTimeout(() => scrollToId(id), 350)
  }
  const goTo = (href: string) => {
    close()
    router.push(href)
  }
  const links: [string, string, string?][] = [
    ['shop', 'Shop all', '/shop'],
    ['showcase', 'Studio 16'],
    ['gaming', 'Gaming'],
    ['offers', 'Deals'],
    ['why', 'Why Noctis'],
    ['reviews', 'Reviews'],
  ]
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          initial={{ clipPath: 'inset(0 0 100% 0)' }}
          animate={{ clipPath: 'inset(0 0 0% 0)' }}
          exit={{ clipPath: 'inset(0 0 100% 0)' }}
          transition={{ duration: 0.7, ease: EASE }}
          className="fixed inset-0 z-[80] flex flex-col overflow-y-auto bg-ink px-5 pb-8 pt-6"
          data-lenis-prevent
        >
          <div className="flex items-center justify-between">
            <Logo />
            <div className="flex items-center gap-2">
              <ThemeToggle className="grid h-11 w-11 place-items-center rounded-full border border-fg/10 text-bone/85" />
              <button onClick={close} aria-label="Close menu" className="grid h-11 w-11 place-items-center rounded-full border border-fg/10">
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          <nav className="mt-12 flex flex-col" aria-label="Mobile">
            {links.map(([id, label, href], i) => (
              <motion.button
                key={id}
                onClick={() => (href ? goTo(href) : nav(id))}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 + i * 0.05, duration: 0.6, ease: EASE }}
                className="flex items-center justify-between border-b border-fg/[0.07] py-4 text-left text-[2rem] font-medium tracking-tight"
              >
                {label}
                <ArrowUpRight className="h-5 w-5 text-mist" />
              </motion.button>
            ))}
          </nav>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="mt-8">
            <p className="eyebrow mb-3">Categories</p>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <button key={c.id} onClick={() => goTo(shopHref(c.id))} className="rounded-full border border-fg/10 px-4 py-2.5 text-sm text-bone/80">
                  {c.title}
                </button>
              ))}
            </div>
            <button onClick={() => open('search')} className="mt-8 flex h-12 w-full items-center gap-3 rounded-full border border-fg/10 px-5 text-mist">
              <Search className="h-4 w-4" /> Search laptops
            </button>
            <button onClick={() => open('wishlist')} className="mt-3 flex h-12 w-full items-center gap-3 rounded-full border border-fg/10 px-5 text-bone/90">
              <Heart className="h-4 w-4 text-ember-fg" /> Wishlist{wishlist.length > 0 && <span className="font-mono text-xs text-mist">· {wishlist.length}</span>}
            </button>
            <Link
              href={customer ? '/account' : '/account/login'}
              onClick={close}
              className="mt-3 flex h-12 w-full items-center gap-3 rounded-full border border-fg/10 px-5 text-bone/90"
            >
              <User className="h-4 w-4 text-ember-fg" /> {customer ? `My account · ${firstName(customer)}` : 'Sign in or create an account'}
            </Link>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

export function Toasts() {
  const { toasts, dismiss, open } = useStore()
  return (
    <div className="pointer-events-none fixed bottom-20 left-1/2 z-[90] flex w-[min(92vw,380px)] -translate-x-1/2 flex-col gap-2 sm:left-auto sm:right-6 sm:translate-x-0 lg:bottom-6" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            layout
            key={t.id}
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 60, transition: { duration: 0.25 } }}
            transition={{ duration: 0.5, ease: EASE }}
            className="pointer-events-auto relative flex items-center gap-3 overflow-hidden rounded-2xl border border-fg/10 bg-graphite/90 p-3 pr-4 shadow-2xl backdrop-blur-xl"
            data-testid="toast"
          >
            {t.image && <LazyImage src={t.image} alt="" sizes="56px" priority className="h-11 w-14 shrink-0" />}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t.title}</p>
              <p className="truncate text-xs text-mist">{t.body}</p>
            </div>
            {t.title === 'Added to bag' && (
              <button
                onClick={() => {
                  dismiss(t.id)
                  open('cart')
                }}
                className="text-xs font-medium text-ember-fg hover:text-ember-soft"
              >
                View
              </button>
            )}
            <motion.span
              className="absolute bottom-0 left-0 h-px bg-ember"
              initial={{ width: '100%' }}
              animate={{ width: '0%' }}
              transition={{ duration: 3.8, ease: 'linear' }}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
