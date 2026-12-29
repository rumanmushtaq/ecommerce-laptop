import type { BagQuoteLine, StoreProductCard, StoreProductDetail, StoreSuggestions, StoreVariant } from '../../src/shared'

/**
 * Storefront product fixtures shared by the mock store server (server-rendered pages) and page.route mocks
 * (browser calls). Money is paisa. Only `import type` from src so Node can run this file directly.
 */

const v = (over: Partial<StoreVariant> & Pick<StoreVariant, 'id' | 'sku' | 'name' | 'options' | 'price'>): StoreVariant => ({
  compareAtPrice: null,
  lowStock: null,
  inStock: true,
  image: null,
  ...over,
})

export const card = (over: Partial<StoreProductCard> & Pick<StoreProductCard, 'slug' | 'name' | 'price'>): StoreProductCard => ({
  brand: { slug: 'noctis', name: 'Noctis' },
  category: { slug: 'laptops', name: 'Laptops' },
  subcategory: { slug: 'creative-pro', name: 'Creative Pro' },
  blurb: 'A machine we would buy ourselves.',
  badge: null,
  image: '/renders/silver.webp',
  hoverImage: null,
  compareAtPrice: null,
  rating: 4.7,
  reviewCount: 120,
  inStock: true,
  lowStock: null,
  defaultVariantId: `var_${over.slug}`,
  variantCount: 1,
  highlights: ['M4 Max', '48GB', '1TB'],
  ...over,
})

/** Three option groups; Lunar has no 64GB build (unavailable combination); Graphite 64GB is sold out. */
export const STUDIO: StoreProductDetail = {
  slug: 'noctis-studio-16',
  name: 'Studio 16 — Graphite Edition',
  brand: { slug: 'noctis', name: 'Noctis', logo: null },
  category: { slug: 'laptops', name: 'Laptops' },
  subcategory: { slug: 'creative-pro', name: 'Creative Pro' },
  blurb: 'Our house-tuned flagship. Calibrated OLED, copper-cut chassis, silent under load.',
  description: 'Built in our own lab and burned in for 48 hours before it ships.\n\nEvery panel is calibrated and arrives with a printed Delta-E report.',
  badge: 'Exclusive',
  rating: 4.9,
  reviewCount: 1284,
  images: [
    { url: '/renders/noctis.webp', alt: 'Studio 16 in Graphite', variantId: null },
    { url: '/renders/graphite.webp', alt: 'Studio 16 from the side', variantId: null },
    { url: '/renders/frost.webp', alt: 'Studio 16 in Lunar', variantId: 'var_studio_lunar_32_1' },
  ],
  specs: [
    { key: 'processor', name: 'Processor', value: 'Core Ultra 9 285H', unit: null },
    { key: 'graphics', name: 'Graphics', value: 'RTX 5070 Ti', unit: null },
    { key: 'display', name: 'Display', value: '16″ 3.2K OLED 120Hz', unit: null },
    { key: 'memory', name: 'Memory', value: '32GB', unit: 'GB' },
    { key: 'weight', name: 'Weight', value: '1.9', unit: 'kg' },
  ],
  variants: [
    v({ id: 'var_studio_graphite_32_1', sku: 'NX-STUDIO-G-32-1', name: 'Graphite · 32GB · 1TB', options: { color: 'Graphite', memory: '32GB', storage: '1TB' }, price: 80_500_000, compareAtPrice: 88_900_000 }),
    v({ id: 'var_studio_graphite_32_2', sku: 'NX-STUDIO-G-32-2', name: 'Graphite · 32GB · 2TB', options: { color: 'Graphite', memory: '32GB', storage: '2TB' }, price: 86_900_000, lowStock: 3 }),
    v({ id: 'var_studio_graphite_64_2', sku: 'NX-STUDIO-G-64-2', name: 'Graphite · 64GB · 2TB', options: { color: 'Graphite', memory: '64GB', storage: '2TB' }, price: 97_500_000, inStock: false }),
    v({ id: 'var_studio_lunar_32_1', sku: 'NX-STUDIO-L-32-1', name: 'Lunar · 32GB · 1TB', options: { color: 'Lunar', memory: '32GB', storage: '1TB' }, price: 81_900_000, image: '/renders/frost.webp' }),
  ],
  model3d: 'laptop',
  variant3d: 'noctis',
  related: [
    card({ slug: 'macbook-pro-16', name: 'MacBook Pro 16″ M4 Max', brand: { slug: 'apple', name: 'Apple' }, price: 91_700_000, compareAtPrice: 97_200_000, image: '/renders/silver.webp' }),
    card({ slug: 'rog-zephyrus-g16', name: 'Zephyrus G16', brand: { slug: 'asus-rog', name: 'ASUS ROG' }, price: 61_100_000, image: '/renders/eclipse.webp', highlights: ['Ryzen AI 9', 'RTX 5080', '32GB'] }),
  ],
}

const single = (slug: string, name: string, brand: string, price: number, image: string, over: Partial<StoreVariant> = {}): StoreProductDetail => ({
  ...STUDIO,
  slug,
  name,
  brand: { slug: brand.toLowerCase().replace(/\s+/g, '-'), name: brand, logo: null },
  subcategory: { slug: 'gaming', name: 'Gaming' },
  badge: null,
  images: [{ url: image, alt: name, variantId: null }],
  variants: [v({ id: `var_${slug}`, sku: `NX-${slug.toUpperCase()}`, name: 'Eclipse Gray · 32GB · 2TB', options: { color: 'Eclipse Gray', memory: '32GB', storage: '2TB' }, price, image, ...over })],
  related: [],
})

export const ZEPHYRUS = single('rog-zephyrus-g16', 'Zephyrus G16', 'ASUS ROG', 61_100_000, '/renders/eclipse.webp')
export const MACBOOK = single('macbook-pro-16', 'MacBook Pro 16″ M4 Max', 'Apple', 91_700_000, '/renders/silver.webp')
export const SOLD_OUT = single('sold-out-demo', 'Titan 18 HX', 'MSI', 140_000_000, '/renders/titan.webp', { inStock: false })
/** Under the Rs 100,000 free-delivery line. */
export const MOUSE = single('mx-master-4', 'MX Master 4', 'Logitech', 2_500_000, '/renders/mouse.webp', { name: 'Graphite', options: { color: 'Graphite' } })
/** Like the products imported from the supplier sheet: one variant without options, no spec table, several photos. */
export const PLAIN: StoreProductDetail = {
  ...single('hdmi-cable-demo', 'HDMI Cable 3m', 'Generic', 56_000, '/renders/mouse.webp', { name: 'Standard', options: {} }),
  specs: [],
  images: ['mouse', 'noctis', 'frost', 'silver', 'titan'].map((f) => ({ url: `/renders/${f}.webp`, alt: 'HDMI Cable 3m', variantId: null })),
}

export const PRODUCTS: Record<string, StoreProductDetail> = Object.fromEntries([STUDIO, ZEPHYRUS, MACBOOK, SOLD_OUT, MOUSE, PLAIN].map((p) => [p.slug, p]))

/** Slugs the mock store server answers specially. */
export const DOWN_SLUG = 'api-down-demo'
export const BROKEN_SLUG = 'api-error-demo'

export const SUGGESTIONS: StoreSuggestions = {
  products: [
    { slug: 'rog-zephyrus-g16', name: 'Zephyrus G16', brand: 'ASUS ROG', image: '/renders/eclipse.webp', price: 61_100_000 },
    { slug: 'noctis-studio-16', name: 'Studio 16 — Graphite Edition', brand: 'Noctis', image: '/renders/noctis.webp', price: 80_500_000 },
  ],
  categories: [{ slug: 'laptops', name: 'Laptops', subcategory: 'gaming', subcategoryName: 'Gaming' }],
  brands: [{ slug: 'asus-rog', name: 'ASUS ROG' }],
}

/** Prices a bag the way the API does, from the fixtures. `tweak` lets a test change a line. */
export function quoteFor(lines: { variantId: string; quantity: number }[], tweak: (q: BagQuoteLine) => BagQuoteLine = (q) => q) {
  const out: BagQuoteLine[] = lines.map(({ variantId, quantity }) => {
    for (const p of Object.values(PRODUCTS)) {
      const variant = p.variants.find((x) => x.id === variantId)
      if (!variant) continue
      const available = variant.inStock ? Math.min(9, variant.lowStock ?? 9) : 0
      const status: BagQuoteLine['status'] = !variant.inStock ? 'out_of_stock' : quantity > available ? 'reduced' : 'ok'
      return tweak({
        variantId,
        slug: p.slug,
        productName: p.name,
        variantName: variant.name,
        sku: variant.sku,
        image: variant.image ?? p.images[0]?.url ?? null,
        price: variant.price,
        compareAtPrice: variant.compareAtPrice,
        quantity: Math.min(quantity, available),
        available,
        status,
      })
    }
    return tweak({ variantId, slug: '', productName: '', variantName: '', sku: '', image: null, price: 0, compareAtPrice: null, quantity: 0, available: 0, status: 'unavailable' })
  })
  return { lines: out, subtotal: out.reduce((n, l) => n + l.price * l.quantity, 0) }
}
