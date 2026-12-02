import { decodeShopFilters, encodeShopFilters, EMPTY_SHOP_FILTERS, type ShopFilters } from '../../shared'

/** Products per request (and per server-rendered first page). */
export const SHOP_PAGE_SIZE = 24

type Query = URLSearchParams | Record<string, string | string[] | undefined>

/**
 * Filters for a shop URL. `/shop/<category>/<subcategory>` are pretty paths: the path wins over
 * `?category=`/`?subcategory=` in the query. Everything else comes from the query via decodeShopFilters.
 */
export function filtersFromUrl(pathname: string, query: Query): ShopFilters {
  const record: Record<string, string | undefined> = {}
  if (query instanceof URLSearchParams) query.forEach((v, k) => (record[k] ??= v))
  else for (const [k, v] of Object.entries(query)) record[k] = Array.isArray(v) ? v[0] : v
  const [category, subcategory] = pathname
    .replace(/^\/shop\/?/, '')
    .split('/')
    .filter(Boolean)
    .map((s) => safeDecode(s))
  if (category) {
    record.category = category
    record.subcategory = subcategory
  }
  return decodeShopFilters(record)
}

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/** The canonical, shareable URL for a set of filters: category and subcategory go in the path. */
export function shopHref(f: Partial<ShopFilters>): string {
  const query = encodeShopFilters({ ...f, category: undefined, subcategory: undefined })
  const path = f.category ? `/shop/${f.category}${f.subcategory ? `/${f.subcategory}` : ''}` : '/shop'
  const qs = query.toString()
  return qs ? `${path}?${qs}` : path
}

/** Query string for GET /store/products (without page/pageSize). Also the cache key of a result list. */
export const productsQuery = (f: ShopFilters) => encodeShopFilters(f).toString()

/** Query string for GET /store/facets: the same filters, minus sort (counts don't depend on order). */
export const facetsQuery = (f: ShopFilters) => encodeShopFilters({ ...f, sort: 'featured' }).toString()

/** Filters a shopper can clear (category, subcategory and sort are navigation, not filters). */
export function clearedFilters(f: ShopFilters): ShopFilters {
  return { ...EMPTY_SHOP_FILTERS, category: f.category, subcategory: f.subcategory, sort: f.sort }
}

export function activeFilterCount(f: ShopFilters): number {
  return (
    f.brands.length +
    (f.minPrice !== undefined || f.maxPrice !== undefined ? 1 : 0) +
    (f.inStock ? 1 : 0) +
    (f.rating ? 1 : 0) +
    (f.q ? 1 : 0) +
    Object.values(f.specs).reduce((n, s) => n + ('values' in s ? s.values.length : 1), 0)
  )
}

/** paisa → whole rupees for inputs, and back */
export const toRupees = (paisa: number) => Math.round(paisa / 100)
export const fromRupees = (rupees: number) => Math.round(rupees * 100)
