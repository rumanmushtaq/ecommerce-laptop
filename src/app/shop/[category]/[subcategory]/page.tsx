import type { Metadata } from 'next'
import { loadShop, shopFiltersFor, shopMetadata, type SearchParams } from '../../../../features/shop/server'
import { ShopView } from '../../../../features/shop/ShopView'

type Params = Promise<{ category: string; subcategory: string }>

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  return shopMetadata(await params)
}

/** /shop/<category>/<subcategory> — the shop page with both preset. */
export default async function ShopSubcategoryPage({ params, searchParams }: { params: Params; searchParams: Promise<SearchParams> }) {
  const filters = await shopFiltersFor(await params, await searchParams)
  return <ShopView initial={await loadShop(filters)} />
}
