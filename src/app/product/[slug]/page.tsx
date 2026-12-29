import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { ProductView } from '../../../features/product/ProductView'
import { ProductUnavailable } from '../../../features/product/ProductStates'
import { isApiError } from '../../../lib/api'
import { storeGet } from '../../../lib/store-api'
import type { StoreProductDetail } from '../../../shared'

type Params = Promise<{ slug: string }>
type Search = Promise<Record<string, string | string[] | undefined>>

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** One API call per request, shared by the metadata and the page. */
const getProduct = cache(async (slug: string): Promise<StoreProductDetail | 'not-found' | 'unavailable'> => {
  if (!SLUG.test(slug) || slug.length > 120) return 'not-found'
  try {
    return await storeGet<StoreProductDetail>(`/store/products/${slug}`)
  } catch (e) {
    if (isApiError(e) && e.status === 404) return 'not-found'
    return 'unavailable'
  }
})

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params
  const p = await getProduct(slug)
  if (p === 'not-found') return { title: 'Product not found', robots: { index: false } }
  if (p === 'unavailable') return { title: 'Product', robots: { index: false } }
  const image = p.images[0]?.url ?? p.variants.find((v) => v.image)?.image ?? null
  const description = p.blurb || `${p.brand.name} ${p.name} at Elite IT Traders.`
  return {
    title: `${p.brand.name} ${p.name}`,
    description,
    alternates: { canonical: `/product/${p.slug}` },
    openGraph: {
      type: 'website',
      title: `${p.brand.name} ${p.name} — Elite IT Traders`,
      description,
      url: `/product/${p.slug}`,
      images: image ? [{ url: image, alt: p.name }] : undefined,
    },
    twitter: { card: image ? 'summary_large_image' : 'summary', title: `${p.brand.name} ${p.name}`, description, images: image ? [image] : undefined },
  }
}

export default async function ProductPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams])
  const p = await getProduct(slug)
  if (p === 'not-found') notFound()
  const v = typeof sp.v === 'string' ? sp.v.slice(0, 80) : undefined
  if (p === 'unavailable') return <ProductUnavailable retryHref={`/product/${slug}${v ? `?v=${encodeURIComponent(v)}` : ''}`} />
  return <ProductView key={p.slug} product={p} initialSku={v} />
}
