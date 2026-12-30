import type { MetadataRoute } from 'next'
import type { StoreCategory, StoreProductPage } from '@/shared'
import { storeGet } from '../lib/store-api'
import { SITE_URL } from '../lib/site-url'

// Rebuilt at most hourly; the catalog changes through the admin, not by the minute
export const revalidate = 3600

/** The API's largest page (storePageSizeSchema) */
const PAGE_SIZE = 48
/** Safety stop: 50 pages × 48 = 2,400 products */
const MAX_PAGES = 50

/** /sitemap.xml: home, the shop, every category and subcategory, and every product. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE_URL}/shop`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/terms`, changeFrequency: 'yearly', priority: 0.3 },
  ]
  try {
    const { items: categories } = await storeGet<{ items: StoreCategory[] }>('/store/categories', 3600)
    for (const c of categories) {
      entries.push({ url: `${SITE_URL}/shop/${c.slug}`, changeFrequency: 'weekly', priority: 0.8 })
      for (const s of c.subcategories) entries.push({ url: `${SITE_URL}/shop/${c.slug}/${s.slug}`, changeFrequency: 'weekly', priority: 0.7 })
    }
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await storeGet<StoreProductPage>(`/store/products?page=${page}&pageSize=${PAGE_SIZE}`, 3600)
      for (const p of res.items) entries.push({ url: `${SITE_URL}/product/${encodeURIComponent(p.slug)}`, changeFrequency: 'weekly', priority: 0.6 })
      if (page * PAGE_SIZE >= res.total || res.items.length === 0) break
    }
  } catch {
    // API down: still serve the pages we know about rather than an error
  }
  return entries
}
