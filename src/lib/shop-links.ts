import type { Category } from '../data/catalog'

/** Landing-page collection → its storefront listing (the API seeds laptops' collections as subcategories). */
const SHOP_PATHS: Record<Category, string> = {
  gaming: '/shop/laptops/gaming',
  business: '/shop/laptops/business',
  creative: '/shop/laptops/creative-pro',
  everyday: '/shop/laptops/everyday',
  ultrabook: '/shop/laptops/ultrabooks',
  desktop: '/shop/desktops',
  monitor: '/shop/monitors',
  accessory: '/shop/accessories',
}

export const shopHref = (c: Category | 'all') => (c === 'all' ? '/shop' : SHOP_PATHS[c])
export const productHref = (slug: string) => `/product/${encodeURIComponent(slug)}`

/** Storefront listing for an API category (and optional subcategory) slug: the shop's pretty paths. */
export const categoryHref = (category: string, subcategory?: string | null) =>
  `/shop/${encodeURIComponent(category)}${subcategory ? `/${encodeURIComponent(subcategory)}` : ''}`
export const brandHref = (brand: string) => `/shop?brand=${encodeURIComponent(brand)}`
