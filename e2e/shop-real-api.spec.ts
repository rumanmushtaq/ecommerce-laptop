import { expect, test } from '@playwright/test'

/**
 * Shop page against a live, seeded Noctis API — only with REAL_API=1, e.g.
 *   (cd ../noctis-api && PORT=4000 node dist/main.js) &
 *   REAL_API=1 API_URL=http://127.0.0.1:4000 npx playwright test e2e/shop-real-api.spec.ts
 */
test.skip(process.env.REAL_API !== '1', 'set REAL_API=1 (and API_URL) to run against a live API')

const count = async (text: string | null) => Number((text ?? '').replace(/[^\d]/g, ''))

test('lists, filters by category and brand, searches, scrolls', async ({ page }) => {
  await page.goto('/shop')
  await expect(page.getByTestId('product-card').first()).toBeVisible()
  const all = await count(await page.getByTestId('result-count').textContent())
  expect(all).toBeGreaterThan(0)

  await page.goto('/shop/laptops')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Laptops')
  const laptops = await count(await page.getByTestId('result-count').textContent())
  expect(laptops).toBeGreaterThan(0)
  expect(laptops).toBeLessThanOrEqual(all)

  const brand = page.getByRole('complementary', { name: 'Filters' }).getByTestId('filter-brand').getByRole('checkbox').first()
  await brand.check()
  await expect(page).toHaveURL(/brand=/)
  await expect.poll(async () => count(await page.getByTestId('result-count').textContent())).toBeLessThanOrEqual(laptops)

  const box = page.getByRole('combobox', { name: 'Search products' })
  await box.fill('gam')
  await expect(page.getByRole('option').first()).toBeVisible()
  await box.press('Escape')

  await page.goto('/shop?q=zzzzzz-nothing')
  await expect(page.getByTestId('empty-state')).toBeVisible()

  const res = await page.request.get('/api/store/facets?category=laptops')
  expect(res.ok()).toBe(true)
  expect((await res.json()).specs.length).toBeGreaterThan(0)
})
