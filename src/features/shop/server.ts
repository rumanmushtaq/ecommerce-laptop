import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { storeGet } from '../../lib/store-api'
import type { ShopFilters, StoreCategory, StoreFacets, StoreProductPage } from '../../shared'
import type { ShopInitialData } from './api'
import { facetsQuery, filtersFromUrl, productsQuery, SHOP_PAGE_SIZE, shopHref } from './url'

export type SearchParams = Record<string, string | string[] | undefined>

const settled = <T,>(r: PromiseSettledResult<T>) => (r.status === 'fulfilled' ? r.value : null)

/** Store categories for server components (cached and tagged by storeGet; null when the API is unreachable). */
export async function loadCategories(): Promise<StoreCategory[] | null> {
  try {
    return (await storeGet<{ items: StoreCategory[] }>('/store/categories', 300)).items
  } catch {
    return null
  }
}

/**
 * Server half of the shop page: the first page of products, the facets and the categories in parallel.
 * Any part that fails is null and the browser fetches it instead (or shows the calm error state), so an API
 * hiccup never turns into a server error page.
 */
export async function loadShop(filters: ShopFilters): Promise<ShopInitialData> {
  const productsQs = productsQuery(filters)
  const facetsQs = facetsQuery(filters)
  const join = (...parts: string[]) => parts.filter(Boolean).join('&')
  const [products, facets, categories] = await Promise.allSettled([
    storeGet<StoreProductPage>(`/store/products?${join(productsQs, `page=1&pageSize=${SHOP_PAGE_SIZE}`)}`, 30),
    storeGet<StoreFacets>(`/store/facets?${facetsQs}`, 30),
    loadCategories(),
  ])
  return { productsQs, facetsQs, products: settled(products), facets: settled(facets), categories: settled(categories) }
}

/** Filters for a shop route; unknown category / subcategory slugs in a pretty path are a 404 (when we can tell). */
export async function shopFiltersFor(path: { category?: string; subcategory?: string }, searchParams: SearchParams) {
  const pathname = ['/shop', path.category, path.subcategory].filter(Boolean).join('/')
  const filters = filtersFromUrl(pathname, searchParams)
  if (path.category) {
    const categories = await loadCategories()
    if (categories) {
      const cat = categories.find((c) => c.slug === filters.category)
      if (!cat || (path.subcategory && !cat.subcategories.some((s) => s.slug === filters.subcategory))) notFound()
    }
  }
  return filters
}

/** Title, description and canonical URL for a shop route. */
export async function shopMetadata(path: { category?: string; subcategory?: string }): Promise<Metadata> {
  const categories = (await loadCategories()) ?? []
  const cat = categories.find((c) => c.slug === path.category)
  const sub = cat?.subcategories.find((s) => s.slug === path.subcategory)
  const title = sub && cat ? (sub.name === cat.name ? cat.name : `${sub.name} ${cat.name}`) : (cat?.name ?? 'Shop all products')
  const description = cat
    ? `${cat.description ?? `Shop ${title.toLowerCase()} at Elite IT Traders.`} Genuine warranty, prices in PKR, delivered in 48 hours.`
    : 'Shop premium laptops, desktop PCs, monitors and accessories at Elite IT Traders. Filter by brand, price and specs — genuine warranty, delivered in 48 hours.'
  return {
    title,
    description,
    alternates: { canonical: shopHref({ category: path.category, subcategory: path.subcategory }) },
    openGraph: { title: `${title} — Elite IT Traders`, description, siteName: 'Elite IT Traders', images: ['/opengraph-image.png'] },
  }
}
