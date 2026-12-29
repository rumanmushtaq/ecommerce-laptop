import { expect, test } from '@playwright/test'
import { queryProducts } from './mocks/store-api'

/**
 * The server-rendered first page (SEO, instant paint). The test web server's API_URL is e2e/mocks/store-server.ts,
 * which serves the shop fixture (store-api.ts). Skipped if API_URL doesn't serve it (e.g. a live API).
 */
const API_URL = process.env.API_URL ?? 'http://127.0.0.1:4200'

test.beforeAll(async ({ request }) => {
  const res = await request.get(`${API_URL}/store/products?category=laptops&subcategory=gaming&pageSize=1`).catch(() => null)
  const body = res?.ok() ? await res.json().catch(() => null) : null
  test.skip(body?.total !== 14, `API_URL (${API_URL}) does not serve the shop fixture`)
})

test.describe('server render', () => {
  test.use({ javaScriptEnabled: false })

  test('HTML already has the products, count, title and filters', async ({ page }) => {
    await page.goto('/shop/laptops/gaming?sort=price_asc')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gaming')
    await expect(page.getByTestId('result-count')).toHaveText('14 products')
    const expected = queryProducts(new URLSearchParams('category=laptops&subcategory=gaming&sort=price_asc')).items.map((i) => i.slug)
    expect(await page.getByTestId('product-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-slug')))).toEqual(expected)
    await expect(page).toHaveTitle('Gaming Laptops — Elite IT Traders')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/shop\/laptops\/gaming$/)
    await expect(page.getByRole('complementary', { name: 'Filters' }).getByTestId('brand-asus')).toBeVisible()
  })

  test('unknown category in a pretty path is a 404', async ({ page }) => {
    const res = await page.goto('/shop/no-such-thing')
    expect(res?.status()).toBe(404)
  })
})

test('hydrates from the server data without refetching page 1', async ({ page }) => {
  const calls: string[] = []
  await page.route('**/api/store/**', async (route) => {
    calls.push(new URL(route.request().url()).pathname)
    await route.fallback()
  })
  await page.goto('/shop/laptops')
  await expect(page.getByTestId('product-card').first()).toBeVisible()
  await page.waitForTimeout(500)
  expect(calls.filter((c) => c === '/api/store/products')).toHaveLength(0)
  expect(calls.filter((c) => c === '/api/store/facets')).toHaveLength(0)
})
