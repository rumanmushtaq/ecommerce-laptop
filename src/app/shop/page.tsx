import type { Metadata } from 'next'
import { loadShop, shopFiltersFor, shopMetadata, type SearchParams } from '../../features/shop/server'
import { ShopView } from '../../features/shop/ShopView'

export function generateMetadata(): Promise<Metadata> {
  return shopMetadata({})
}

/** /shop — every filter lives in the query string (see encodeShopFilters). */
export default async function ShopPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const filters = await shopFiltersFor({}, await searchParams)
  return <ShopView initial={await loadShop(filters)} />
}
