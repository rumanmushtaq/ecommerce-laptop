import type { Metadata } from 'next'
import { loadShop, shopFiltersFor, shopMetadata, type SearchParams } from '../../../features/shop/server'
import { ShopView } from '../../../features/shop/ShopView'

type Params = Promise<{ category: string }>

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return shopMetadata(await params)
}

/** /shop/<category> — the shop page with the category preset. */
export default async function ShopCategoryPage({ params, searchParams }: { params: Params; searchParams: Promise<SearchParams> }) {
  const filters = await shopFiltersFor(await params, await searchParams)
  return <ShopView initial={await loadShop(filters)} />
}
