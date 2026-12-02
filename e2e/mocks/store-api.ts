/**
 * In-memory mock of the Noctis storefront API (docs/store-contract.md in noctis-api), for Playwright.
 *
 * Two ways to use the same fixture and the same query engine:
 *
 *  1. In the browser, with page.route:
 *       const store = await mockStoreApi(page)                 // answers /api/store/*
 *       store.count('GET /store/products')                     // calls seen
 *       store.down = true                                      // every store call now fails (network error)
 *     Overrides per "METHOD /path" replace a default answer: mockStoreApi(page, { overrides: { 'GET /store/suggest': () => ({ status: 500 }) } })
 *     If you also use mockApi() from ../mock-api (account routes), call mockStoreApi AFTER it: Playwright tries the
 *     newest route first and this one hands anything outside /api/store/ back with route.fallback().
 *
 *  2. For server components, over HTTP: e2e/mocks/store-server.ts (the Playwright web server's API_URL, port 4200)
 *     routes to handleStoreRequest. POST /__mock/state
 *     {"down": true} makes every /store request 503 until switched back (setStoreServerDown).
 *
 * Matches the API's rules: spec filters only apply with a category; `min..max` only for NUMBER specs; yes/no options
 * are labelled Yes/No with values true/false; a selected value matching nothing is listed with count 0; category
 * counts ignore category, subcategory and spec filters; ratings = "rating ≥ n" for 5..1; brands sorted by name.
 *
 * Fixture: 60 products (40 laptops over 5 subcategories, 6 desktops, 7 monitors, 7 accessories), 13 brands,
 * laptop specs memory (SELECT), gpu (SELECT), screen_size (NUMBER, ″), touchscreen (BOOLEAN). Fully deterministic.
 */
import type { Page, Route } from '@playwright/test'
import {
  decodeShopFilters,
  type ApiErrorBody,
  type BagQuoteLine,
  type ShopFilters,
  type StoreCategory,
  type StoreFacets,
  type StoreProductCard,
  type StoreProductDetail,
  type StoreProductPage,
  type StoreSuggestions,
} from '../../src/shared'

// ---------------------------------------------------------------- fixture

type AttrType = 'TEXT' | 'NUMBER' | 'SELECT' | 'BOOLEAN'
interface Attr {
  key: string
  name: string
  type: AttrType
  unit: string | null
}

export interface FixtureProduct extends StoreProductCard {
  featured: boolean
  createdAt: number
  sold: number
  /** attribute key → raw value ("32GB", "16", "true") */
  specs: Record<string, string>
  stock: number
}

export const BRANDS: Record<string, string> = {
  asus: 'ASUS ROG',
  apple: 'Apple',
  lenovo: 'Lenovo',
  razer: 'Razer',
  dell: 'Dell',
  msi: 'MSI',
  hp: 'HP',
  microsoft: 'Microsoft',
  samsung: 'Samsung',
  acer: 'Acer',
  logitech: 'Logitech',
  sony: 'Sony',
  noctis: 'Noctis',
}

export const CATEGORIES: StoreCategory[] = [
  {
    slug: 'laptops',
    name: 'Laptops',
    description: 'Gaming rigs, business machines and featherweight ultrabooks.',
    image: '/renders/eclipse.webp',
    productCount: 0,
    subcategories: [
      { slug: 'gaming', name: 'Gaming', image: null, productCount: 0 },
      { slug: 'business', name: 'Business', image: null, productCount: 0 },
      { slug: 'creative-pro', name: 'Creative Pro', image: null, productCount: 0 },
      { slug: 'everyday', name: 'Everyday', image: null, productCount: 0 },
      { slug: 'ultrabooks', name: 'Ultrabooks', image: null, productCount: 0 },
    ],
  },
  { slug: 'desktops', name: 'Desktops', description: 'Hand-built towers and tiny studios.', image: '/renders/forge.webp', productCount: 0, subcategories: [{ slug: 'desktop-pcs', name: 'Desktop PCs', image: null, productCount: 0 }] },
  { slug: 'monitors', name: 'Monitors', description: 'OLED, 5K and 480Hz displays.', image: '/renders/odyssey.webp', productCount: 0, subcategories: [{ slug: 'monitors', name: 'Monitors', image: null, productCount: 0 }] },
  { slug: 'accessories', name: 'Accessories', description: 'Keyboards, mice, audio, storage and docks.', image: '/renders/keyboard.webp', productCount: 0, subcategories: [{ slug: 'accessories', name: 'Accessories', image: null, productCount: 0 }] },
]

export const ATTRIBUTES: Record<string, Attr[]> = {
  laptops: [
    { key: 'memory', name: 'Memory', type: 'SELECT', unit: null },
    { key: 'gpu', name: 'Graphics', type: 'SELECT', unit: null },
    { key: 'screen_size', name: 'Screen size', type: 'NUMBER', unit: '″' },
    { key: 'touchscreen', name: 'Touchscreen', type: 'BOOLEAN', unit: null },
  ],
  desktops: [
    { key: 'gpu', name: 'Graphics', type: 'SELECT', unit: null },
    { key: 'memory', name: 'Memory', type: 'SELECT', unit: null },
  ],
  monitors: [
    { key: 'panel', name: 'Panel', type: 'SELECT', unit: null },
    { key: 'refresh_rate', name: 'Refresh rate', type: 'NUMBER', unit: 'Hz' },
  ],
  accessories: [],
}

const MEMORY_ORDER = ['8GB', '16GB', '32GB', '48GB', '64GB', '128GB']
/** SELECT/BOOLEAN options keep the attribute's own order (like the API), not alphabetical. */
const OPTION_ORDER: Record<string, string[]> = {
  memory: MEMORY_ORDER,
  gpu: ['Integrated', 'Apple GPU', 'RTX 5060', 'RTX 5070', 'RTX 5070 Ti', 'RTX 5080', 'RTX 5090'],
  panel: ['OLED', 'IPS'],
  touchscreen: ['true', 'false'],
}
const optionRank = (key: string, v: string) => {
  const i = OPTION_ORDER[key]?.indexOf(v) ?? -1
  return i === -1 ? 999 : i
}

// [brand, name, image, hoverImage] per subcategory
const MODELS: Record<string, [string, string, string, string | null][]> = {
  gaming: [
    ['asus', 'Zephyrus G16', 'eclipse', 'stealth'],
    ['asus', 'Strix Scar 18', 'stealth', null],
    ['razer', 'Blade 16', 'stealth', 'eclipse'],
    ['razer', 'Blade 14', 'eclipse', null],
    ['msi', 'Titan 18 HX', 'titan', 'titan-hero'],
    ['msi', 'Raider GE78', 'titan', null],
    ['lenovo', 'Legion Pro 7i', 'stealth', null],
    ['lenovo', 'Legion Slim 5', 'eclipse', null],
    ['dell', 'Alienware m18', 'titan', null],
    ['dell', 'Alienware x16', 'stealth', null],
    ['hp', 'Omen Transcend 14', 'eclipse', null],
    ['hp', 'Victus 16', 'stealth', null],
    ['noctis', 'Forge Blade 16', 'forge-hero', 'eclipse'],
    ['acer', 'Predator Helios 18', 'titan', null],
  ],
  business: [
    ['lenovo', 'ThinkPad X1 Carbon Gen 13', 'carbon', null],
    ['lenovo', 'ThinkPad T14s', 'carbon', null],
    ['dell', 'Latitude 7450', 'graphite', null],
    ['hp', 'EliteBook 840 G11', 'frost', null],
    ['hp', 'ZBook Firefly 14', 'graphite', null],
    ['microsoft', 'Surface Laptop 7 for Business', 'sage', null],
    ['apple', 'MacBook Air 15″ M4', 'silver', 'silver-side'],
    ['asus', 'ExpertBook B9', 'graphite', null],
  ],
  'creative-pro': [
    ['noctis', 'Studio 16 — Graphite Edition', 'noctis', 'copper'],
    ['apple', 'MacBook Pro 16″ M4 Max', 'silver', 'silver-side'],
    ['apple', 'MacBook Pro 14″ M4 Pro', 'silver-side', 'silver'],
    ['dell', 'XPS 16 OLED', 'graphite', null],
    ['asus', 'ProArt P16', 'copper', null],
    ['razer', 'Blade 18 Studio', 'stealth', null],
    ['msi', 'Creator Z17', 'titan', null],
  ],
  everyday: [
    ['hp', 'Pavilion Plus 14', 'frost', null],
    ['acer', 'Swift Go 14', 'compact', null],
    ['lenovo', 'IdeaPad Slim 5', 'compact', null],
    ['dell', 'Inspiron 14 Plus', 'frost', null],
    ['asus', 'Vivobook S15', 'compact', null],
    ['microsoft', 'Surface Laptop Go 4', 'sage', null],
  ],
  ultrabooks: [
    ['dell', 'XPS 14', 'graphite', 'frost'],
    ['hp', 'Spectre x360 14', 'copper', null],
    ['microsoft', 'Surface Laptop 7', 'sage', null],
    ['samsung', 'Galaxy Book5 Pro', 'graphite', null],
    ['lenovo', 'Yoga Slim 7x', 'frost', null],
  ],
  'desktop-pcs': [
    ['noctis', 'Forge X Tower', 'forge', 'forge-hero'],
    ['lenovo', 'Legion Tower 7i', 'forge', null],
    ['apple', 'Mac Studio M4 Ultra', 'dock', null],
    ['msi', 'MEG Trident X2', 'forge', null],
    ['hp', 'Omen 45L', 'forge', null],
    ['dell', 'Alienware Aurora R16', 'forge', null],
  ],
  monitors: [
    ['samsung', 'Odyssey OLED G9 49″', 'odyssey', null],
    ['apple', 'Studio Display 27″', 'studio-display', null],
    ['dell', 'UltraSharp 32 OLED', 'ultrafine', null],
    ['asus', 'ROG Swift 27″ OLED', 'swift', null],
    ['lenovo', 'Legion Y34wz', 'odyssey', null],
    ['msi', 'MAG 321UPX QD-OLED', 'swift', null],
    ['acer', 'Predator X32 X', 'ultrafine', null],
  ],
  accessories: [
    ['noctis', 'Keys 75 Mechanical Keyboard', 'keyboard', null],
    ['logitech', 'MX Master 4', 'mouse', null],
    ['sony', 'WH-1000XM6 Headphones', 'headphones', null],
    ['samsung', 'T9 Portable SSD 2TB', 'ssd', null],
    ['logitech', 'MX Keys S', 'keyboard', null],
    ['razer', 'DeathAdder V4 Pro', 'mouse', null],
    ['noctis', 'TS5 Plus Thunderbolt Dock', 'dock', null],
  ],
}

const BASE_PRICE: Record<string, number> = { gaming: 420_000, business: 360_000, 'creative-pro': 620_000, everyday: 180_000, ultrabooks: 330_000, 'desktop-pcs': 520_000, monitors: 140_000, accessories: 18_000 }
const PRICE_SPAN: Record<string, number> = { gaming: 300_000, business: 200_000, 'creative-pro': 300_000, everyday: 120_000, ultrabooks: 150_000, 'desktop-pcs': 400_000, monitors: 260_000, accessories: 60_000 }
const GPUS = ['RTX 5060', 'RTX 5070', 'RTX 5070 Ti', 'RTX 5080', 'RTX 5090']
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[″"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

function buildProducts(): FixtureProduct[] {
  const out: FixtureProduct[] = []
  let n = 0
  for (const cat of CATEGORIES) {
    for (const sub of cat.subcategories) {
      MODELS[sub.slug].forEach(([brand, name, image, hover], i) => {
        n++
        const specs: Record<string, string> = {}
        const highlights: string[] = []
        if (cat.slug === 'laptops' || cat.slug === 'desktops') {
          const memory = ['16GB', '32GB', '64GB', '32GB', '16GB'][(n + i) % 5]
          const gpu = sub.slug === 'gaming' || cat.slug === 'desktops' ? GPUS[(i * 2 + n) % GPUS.length] : brand === 'apple' ? 'Apple GPU' : 'Integrated'
          specs.memory = memory
          specs.gpu = gpu
          highlights.push(brand === 'apple' ? 'M4' : i % 2 ? 'Core Ultra 9' : 'Ryzen AI 9', gpu, memory)
          if (cat.slug === 'laptops') {
            const size = [14, 16, 15.6, 18, 13.4][(n + i * 3) % 5]
            specs.screen_size = String(size)
            specs.touchscreen = sub.slug === 'ultrabooks' || (sub.slug === 'business' && i % 3 === 0) ? 'true' : 'false'
            highlights.push(`${size}″`)
          }
        } else if (cat.slug === 'monitors') {
          specs.panel = i % 3 === 1 ? 'IPS' : 'OLED'
          specs.refresh_rate = String([240, 60, 120, 360, 165, 240, 480][i])
          highlights.push(specs.panel, `${specs.refresh_rate}Hz`)
        } else highlights.push('Wireless')

        const rupees = BASE_PRICE[sub.slug] + ((n * 37_000 + i * 53_000) % PRICE_SPAN[sub.slug])
        const price = Math.round(rupees / 100) * 10_000 // paisa, whole hundreds of rupees
        const stock = n % 9 === 4 ? 0 : n % 7 === 3 ? 3 : 10 + (n % 12)
        const slug = slugify(`${BRANDS[brand]} ${name}`)
        out.push({
          slug,
          name,
          brand: { slug: brand, name: BRANDS[brand] },
          category: { slug: cat.slug, name: cat.name },
          subcategory: { slug: sub.slug, name: sub.name },
          blurb: `${BRANDS[brand]} ${name} — ${highlights.join(', ')}.`,
          badge: n % 11 === 0 ? 'Bestseller' : n % 13 === 0 ? 'New' : null,
          image: `/renders/${image}.webp`,
          hoverImage: hover ? `/renders/${hover}.webp` : null,
          price,
          compareAtPrice: n % 3 === 0 ? price + 2_500_000 : null,
          rating: Math.round((3.4 + ((n * 7) % 16) / 10) * 10) / 10,
          reviewCount: (n * 97) % 1400,
          inStock: stock > 0,
          lowStock: stock > 0 && stock <= 5 ? stock : null,
          defaultVariantId: `var_${slug}`,
          variantCount: cat.slug === 'laptops' ? 2 : 1,
          highlights: highlights.slice(0, 4),
          featured: n % 5 === 1,
          createdAt: Date.UTC(2026, 0, 1) + n * 86_400_000 * ((n * 13) % 7 === 0 ? 3 : 1),
          sold: (n * 53) % 400,
          specs,
          stock,
        })
      })
    }
  }
  return out
}

export const PRODUCTS: FixtureProduct[] = buildProducts()

// ---------------------------------------------------------------- query engine (same rules as the contract)

type Ignore = 'category' | 'brand' | 'price' | 'stock' | 'rating' | `spec:${string}` | null

function matchesQ(p: FixtureProduct, q: string) {
  const hay = [p.name, p.brand.name, p.blurb, p.defaultVariantId, ...Object.values(p.specs)].join(' ').toLowerCase()
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w))
}

function filterable(category?: string) {
  return category ? (ATTRIBUTES[category] ?? []) : []
}

export function matches(p: FixtureProduct, f: ShopFilters, ignore: Ignore = null): boolean {
  if (ignore !== 'category') {
    if (f.category && p.category.slug !== f.category) return false
    if (f.subcategory && p.subcategory.slug !== f.subcategory) return false
  }
  if (ignore !== 'brand' && f.brands.length && !f.brands.includes(p.brand.slug)) return false
  if (ignore !== 'price') {
    if (f.minPrice !== undefined && p.price < f.minPrice) return false
    if (f.maxPrice !== undefined && p.price > f.maxPrice) return false
  }
  if (ignore !== 'stock' && f.inStock && !p.inStock) return false
  if (ignore !== 'rating' && f.rating && p.rating < f.rating) return false
  if (f.q && !matchesQ(p, f.q)) return false
  if (ignore !== 'category') {
    for (const attr of filterable(f.category)) {
      const sf = f.specs[attr.key]
      if (!sf || ignore === `spec:${attr.key}`) continue
      if (!('values' in sf) && attr.type !== 'NUMBER') continue // ranges only apply to NUMBER specs
      const raw = p.specs[attr.key]
      if (raw === undefined) return false
      if ('values' in sf) {
        if (!sf.values.includes(raw)) return false
      } else {
        const v = Number(raw)
        if (sf.min !== undefined && v < sf.min) return false
        if (sf.max !== undefined && v > sf.max) return false
      }
    }
  }
  return true
}

function sortProducts(list: FixtureProduct[], sort: ShopFilters['sort']) {
  const by = {
    featured: (a: FixtureProduct, b: FixtureProduct) => Number(b.featured) - Number(a.featured) || b.rating - a.rating || b.createdAt - a.createdAt,
    newest: (a: FixtureProduct, b: FixtureProduct) => b.createdAt - a.createdAt,
    price_asc: (a: FixtureProduct, b: FixtureProduct) => a.price - b.price,
    price_desc: (a: FixtureProduct, b: FixtureProduct) => b.price - a.price,
    best_selling: (a: FixtureProduct, b: FixtureProduct) => b.sold - a.sold || b.rating - a.rating,
    top_rated: (a: FixtureProduct, b: FixtureProduct) => b.rating - a.rating || b.reviewCount - a.reviewCount,
  }[sort]
  return [...list].sort((a, b) => by(a, b) || a.slug.localeCompare(b.slug))
}

const toCard = (p: FixtureProduct): StoreProductCard => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { featured, createdAt, sold, specs, stock, ...card } = p
  return card
}

export function queryProducts(params: URLSearchParams, products = PRODUCTS): StoreProductPage {
  const f = decodeShopFilters(params)
  const page = Math.max(1, Number(params.get('page')) || 1)
  const pageSize = Math.min(48, Math.max(1, Number(params.get('pageSize')) || 24))
  const all = sortProducts(
    products.filter((p) => matches(p, f)),
    f.sort,
  )
  return { items: all.slice((page - 1) * pageSize, page * pageSize).map(toCard), total: all.length, page, pageSize }
}

export function queryFacets(params: URLSearchParams, products = PRODUCTS): StoreFacets {
  const f = decodeShopFilters(params)
  const count = (pred: (p: FixtureProduct) => boolean) => products.filter(pred).length
  const noCat = products.filter((p) => matches(p, { ...f, specs: {} }, 'category'))
  const categories = CATEGORIES.map((c) => ({
    slug: c.slug,
    name: c.name,
    count: noCat.filter((p) => p.category.slug === c.slug).length,
    subcategories: c.subcategories.map((s) => ({ slug: s.slug, name: s.name, count: noCat.filter((p) => p.category.slug === c.slug && p.subcategory.slug === s.slug).length })),
  }))
  const brandBase = products.filter((p) => matches(p, f, 'brand'))
  const brands = Object.entries(BRANDS)
    .map(([slug, label]) => ({ slug, value: slug, label, count: brandBase.filter((p) => p.brand.slug === slug).length }))
    .filter((b) => b.count > 0 || f.brands.includes(b.slug))
    .sort((a, b) => a.label.localeCompare(b.label))
  const priceBase = products.filter((p) => matches(p, f, 'price'))
  const specs = filterable(f.category).map((attr) => {
    const base = products.filter((p) => matches(p, f, `spec:${attr.key}`) && p.specs[attr.key] !== undefined)
    const sel = f.specs[attr.key]
    const selected = sel && 'values' in sel ? sel.values : []
    const values = [...new Set([...base.map((p) => p.specs[attr.key]), ...selected])]
    const options =
      attr.type === 'NUMBER'
        ? []
        : values
            .map((v) => ({ value: v, label: attr.type === 'BOOLEAN' ? (v === 'true' ? 'Yes' : 'No') : v, count: base.filter((p) => p.specs[attr.key] === v).length }))
            .filter((o) => o.count > 0 || selected.includes(o.value))
            .sort((a, b) => optionRank(attr.key, a.value) - optionRank(attr.key, b.value) || a.label.localeCompare(b.label))
    const nums = base.map((p) => Number(p.specs[attr.key]))
    return { ...attr, options, range: attr.type === 'NUMBER' && nums.length ? { min: Math.min(...nums), max: Math.max(...nums) } : null }
  })
  const ratingBase = products.filter((p) => matches(p, f, 'rating'))
  return {
    categories,
    brands,
    price: priceBase.length ? { min: Math.min(...priceBase.map((p) => p.price)), max: Math.max(...priceBase.map((p) => p.price)) } : null,
    inStock: count((p) => matches(p, f, 'stock') && p.inStock),
    ratings: [5, 4, 3, 2, 1].map((rating) => ({ rating, count: ratingBase.filter((p) => p.rating >= rating).length })),
    specs,
    total: count((p) => matches(p, f)),
  }
}

export function queryCategories(products = PRODUCTS): { items: StoreCategory[] } {
  return {
    items: CATEGORIES.map((c) => ({
      ...c,
      productCount: products.filter((p) => p.category.slug === c.slug).length,
      subcategories: c.subcategories.map((s) => ({ ...s, productCount: products.filter((p) => p.subcategory.slug === s.slug).length })),
    })),
  }
}

export function querySuggest(q: string, products = PRODUCTS): StoreSuggestions {
  const term = q.trim().toLowerCase()
  if (term.length < 2) return { products: [], categories: [], brands: [] }
  const words = term.split(/\s+/)
  const hit = (s: string) => words.every((w) => s.toLowerCase().includes(w))
  return {
    products: products
      .filter((p) => matchesQ(p, term))
      .slice(0, 6)
      .map((p) => ({ slug: p.slug, name: p.name, brand: p.brand.name, image: p.image, price: p.price })),
    categories: CATEGORIES.flatMap((c) => [
      ...(hit(c.name) ? [{ slug: c.slug, name: c.name, subcategory: null, subcategoryName: null }] : []),
      ...c.subcategories.filter((s) => s.name !== c.name && hit(s.name)).map((s) => ({ slug: c.slug, name: c.name, subcategory: s.slug, subcategoryName: s.name })),
    ]).slice(0, 4),
    brands: Object.entries(BRANDS)
      .filter(([, name]) => hit(name))
      .slice(0, 4)
      .map(([slug, name]) => ({ slug, name })),
  }
}

/** Product page shape for the fixture product (one or two variants), or null when unknown. */
export function queryProduct(slug: string, products = PRODUCTS): StoreProductDetail | null {
  const p = products.find((x) => x.slug === slug)
  if (!p) return null
  const attrs = ATTRIBUTES[p.category.slug] ?? []
  const base = { compareAtPrice: p.compareAtPrice, lowStock: p.lowStock, inStock: p.inStock, image: p.image }
  const variants =
    p.variantCount > 1
      ? [
          { ...base, id: p.defaultVariantId, sku: `${p.slug}-std`.toUpperCase(), name: p.specs.memory ?? 'Standard', options: { memory: p.specs.memory }, price: p.price },
          { ...base, id: `${p.defaultVariantId}-max`, sku: `${p.slug}-max`.toUpperCase(), name: '64GB', options: { memory: '64GB' }, price: p.price + 6_000_000, compareAtPrice: null },
        ]
      : [{ ...base, id: p.defaultVariantId, sku: `${p.slug}-std`.toUpperCase(), name: 'Standard', options: {}, price: p.price }]
  return {
    slug: p.slug,
    name: p.name,
    brand: { ...p.brand, logo: null },
    category: p.category,
    subcategory: p.subcategory,
    blurb: p.blurb,
    description: `${p.blurb} Tuned and tested by Noctis.`,
    badge: p.badge,
    rating: p.rating,
    reviewCount: p.reviewCount,
    images: [p.image, p.hoverImage].filter((u): u is string => !!u).map((url) => ({ url, alt: `${p.brand.name} ${p.name}`, variantId: null })),
    specs: attrs.filter((a) => p.specs[a.key] !== undefined).map((a) => ({ key: a.key, name: a.name, value: p.specs[a.key], unit: a.unit })),
    variants,
    model3d: null,
    variant3d: null,
    related: products
      .filter((x) => x.slug !== p.slug && x.subcategory.slug === p.subcategory.slug)
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 8)
      .map(toCard),
  }
}

export function quoteBag(body: unknown, products = PRODUCTS): { lines: BagQuoteLine[]; subtotal: number } {
  const lines = ((body as { lines?: { variantId: string; quantity: number }[] })?.lines ?? []).map<BagQuoteLine>((l) => {
    const p = products.find((x) => l.variantId.startsWith(x.defaultVariantId))
    const detail = p ? queryProduct(p.slug, products) : null
    const v = detail?.variants.find((x) => x.id === l.variantId)
    if (!p || !v) return { variantId: l.variantId, slug: '', productName: '', variantName: '', sku: '', image: null, price: 0, compareAtPrice: null, quantity: 0, available: 0, status: 'unavailable' }
    const available = Math.min(9, p.stock)
    const quantity = Math.min(l.quantity, available)
    const status = available === 0 ? 'out_of_stock' : quantity < l.quantity ? 'reduced' : 'ok'
    return { variantId: v.id, slug: p.slug, productName: p.name, variantName: v.name, sku: v.sku, image: v.image, price: v.price, compareAtPrice: v.compareAtPrice, quantity, available, status }
  })
  return { lines, subtotal: lines.reduce((n, l) => n + l.price * l.quantity, 0) }
}

// ---------------------------------------------------------------- one router for both transports

export interface StoreReply {
  status: number
  body?: unknown
  delayMs?: number
}

const notFound = (message = 'Not found'): StoreReply => ({ status: 404, body: { statusCode: 404, code: 'NOT_FOUND', message } satisfies ApiErrorBody })

/** Simulated outage for the HTTP transport: set with POST /__mock/state {"down": true} (see setStoreServerDown). */
let serverDown = false

/**
 * Answers one storefront request. `path` is the API path without /api (e.g. "/store/products").
 * Also answers POST /__mock/state {"down": boolean}: while down, every /store request gets 503.
 */
export function handleStoreRequest(method: string, path: string, query: URLSearchParams, body: unknown, products = PRODUCTS): StoreReply {
  if (path === '/__mock/state') {
    if (method === 'POST') serverDown = !!(body as { down?: boolean } | undefined)?.down
    return { status: 200, body: { down: serverDown } }
  }
  if (serverDown && path.startsWith('/store/')) return { status: 503, body: { statusCode: 503, code: 'UNAVAILABLE', message: 'Mock API is down' } satisfies ApiErrorBody }
  if (method === 'GET' && path === '/store/categories') return { status: 200, body: queryCategories(products) }
  if (method === 'GET' && path === '/store/products') return { status: 200, body: queryProducts(query, products) }
  if (method === 'GET' && path === '/store/facets') return { status: 200, body: queryFacets(query, products) }
  if (method === 'GET' && path === '/store/suggest') return { status: 200, body: querySuggest(query.get('q') ?? '', products) }
  if (method === 'POST' && path === '/store/bag/quote') return { status: 200, body: quoteBag(body, products) }
  const m = method === 'GET' && path.match(/^\/store\/products\/([^/]+)$/)
  if (m) {
    const detail = queryProduct(decodeURIComponent(m[1]), products)
    return detail ? { status: 200, body: detail } : notFound('Product not found')
  }
  return notFound()
}

// ---------------------------------------------------------------- page.route transport

export interface StoreCall {
  method: string
  path: string
  query: URLSearchParams
  body: unknown
}

export type StoreHandler = (call: StoreCall) => StoreReply | undefined

export interface StoreMock {
  calls: StoreCall[]
  /** Calls to one endpoint, e.g. count('GET /store/products'). */
  count: (key: string) => number
  /** Calls to one endpoint, newest last. */
  callsTo: (key: string) => StoreCall[]
  /** While true every store request fails at the network level (API down). */
  down: boolean
}

/**
 * Answers /api/store/* in the page from the fixture. Options:
 * - `overrides`: per "METHOD /path" handlers; return undefined to fall back to the default answer.
 * - `delayMs`: delay every answer (to see loading states).
 * - `products`: a different product list (e.g. [] for an empty store).
 */
export async function mockStoreApi(
  page: Page,
  { overrides = {}, delayMs = 0, products = PRODUCTS }: { overrides?: Record<string, StoreHandler>; delayMs?: number; products?: FixtureProduct[] } = {},
): Promise<StoreMock> {
  const mock: StoreMock = {
    calls: [],
    count: (key) => mock.callsTo(key).length,
    callsTo: (key) => mock.calls.filter((c) => `${c.method} ${c.path}` === key),
    down: false,
  }
  await page.route('**/api/**', async (route: Route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (!url.pathname.startsWith('/api/store/')) return route.fallback()
    const path = url.pathname.replace(/^\/api/, '')
    let body: unknown
    try {
      body = req.postDataJSON()
    } catch {
      body = req.postData()
    }
    const call: StoreCall = { method: req.method(), path, query: url.searchParams, body }
    mock.calls.push(call)
    if (mock.down) return route.abort('connectionrefused')
    const reply = overrides[`${call.method} ${path}`]?.(call) ?? handleStoreRequest(call.method, path, url.searchParams, body, products)
    const wait = reply.delayMs ?? delayMs
    if (wait) await new Promise((r) => setTimeout(r, wait))
    await route.fulfill({ status: reply.status, contentType: 'application/json', body: reply.body === undefined ? '' : JSON.stringify(reply.body) })
  })
  return mock
}

// ---------------------------------------------------------------- HTTP transport (server components)

/** API_URL of the test web server (the HTTP mock in the mocked suite). */
export const SERVER_API_URL = process.env.API_URL ?? 'http://127.0.0.1:4200'

/**
 * Flips the HTTP mock's simulated outage, so server-rendered pages see the API down too. No-op when nothing
 * answers there. Always switch it back (try/finally).
 */
export async function setStoreServerDown(down: boolean, base = SERVER_API_URL) {
  await fetch(`${base}/__mock/state`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ down }) }).catch(() => undefined)
}
