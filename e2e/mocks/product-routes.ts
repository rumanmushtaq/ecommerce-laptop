import type { Page } from '@playwright/test'
import type { BagQuoteLine } from '../../src/shared'
import { PRODUCTS, quoteFor, SUGGESTIONS } from './product-fixtures'

export interface StoreCalls {
  products: string[]
  quotes: { variantId: string; quantity: number }[][]
  suggest: string[]
}

/**
 * Answers the browser's /api/store/* calls from the product fixtures. Register after mockApi() (later routes win).
 * `quote` changes how a bag line is priced; `productStatus` forces an error status for product lookups.
 */
export async function mockStore(page: Page, opts: { quote?: (q: BagQuoteLine) => BagQuoteLine; productStatus?: number; productDelayMs?: number } = {}): Promise<StoreCalls> {
  const calls: StoreCalls = { products: [], quotes: [], suggest: [] }
  const json = (status: number, body: unknown) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })

  await page.route('**/api/store/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname.replace(/^\/api/, '')
    const product = path.match(/^\/store\/products\/([^/]+)$/)
    if (req.method() === 'GET' && product) {
      const slug = decodeURIComponent(product[1])
      calls.products.push(slug)
      if (opts.productDelayMs) await new Promise((r) => setTimeout(r, opts.productDelayMs))
      if (opts.productStatus) return route.fulfill(json(opts.productStatus, { statusCode: opts.productStatus, code: 'UNAVAILABLE', message: 'Down' }))
      const p = PRODUCTS[slug]
      return route.fulfill(p ? json(200, p) : json(404, { statusCode: 404, code: 'NOT_FOUND', message: 'Not found' }))
    }
    if (req.method() === 'POST' && path === '/store/bag/quote') {
      const body = req.postDataJSON() as { lines: { variantId: string; quantity: number }[] }
      calls.quotes.push(body.lines)
      return route.fulfill(json(200, quoteFor(body.lines, opts.quote)))
    }
    if (req.method() === 'GET' && path === '/store/suggest') {
      calls.suggest.push(url.searchParams.get('q') ?? '')
      return route.fulfill(json(200, SUGGESTIONS))
    }
    return route.fulfill(json(404, { statusCode: 404, code: 'NOT_FOUND', message: 'Not found' }))
  })
  return calls
}

/** A bag saved in localStorage before the page loads (zustand persist format). */
export async function seedBag(page: Page, lines: { variantId: string; slug: string; productName: string; variantName: string; sku: string; image: string | null; price: number; compareAtPrice: number | null; quantity: number }[]) {
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem('bag-seeded')) {
      localStorage.setItem('noctis-bag-v2', value)
      sessionStorage.setItem('bag-seeded', '1')
    }
  }, JSON.stringify({ state: { lines }, version: 1 }))
}
