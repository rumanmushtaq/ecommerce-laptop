import { expect, test } from '@playwright/test'
import type { StoreProductPage } from '../src/shared'

/**
 * Guest checkout against a live, seeded Noctis API — only with REAL_API=1, e.g.
 *   (cd ../noctis-api && PORT=4000 node dist/main.js) &
 *   REAL_API=1 API_URL=http://127.0.0.1:4000 npx playwright test e2e/checkout-real-api.spec.ts
 */
test.skip(process.env.REAL_API !== '1', 'set REAL_API=1 (and API_URL) to run against a live API')

test('seeded product → bag → guest checkout → confirmation → tracking', async ({ page }) => {
  const res = await page.request.get('/api/store/products?pageSize=48')
  expect(res.ok()).toBe(true)
  const { items } = (await res.json()) as StoreProductPage
  const product = items.find((p) => p.inStock)
  expect(product, 'a seeded product in stock').toBeTruthy()

  await page.goto(`/product/${product!.slug}`)
  await page.getByTestId('add-to-bag').click()
  // The click can land before the page's scripts do; it is replayed then, so wait for the count before leaving
  await expect(page.getByRole('button', { name: /^Bag, 1 item/ })).toBeAttached()
  await page.goto('/checkout')
  await expect(page.getByTestId('summary-total')).toBeVisible()
  await expect(page.getByTestId('place-order')).toBeEnabled()

  const stamp = Date.now()
  const phone = `03${String(stamp).slice(-9)}`
  await page.getByLabel('Full name', { exact: true }).fill('E2E Guest')
  await page.getByLabel('Mobile number', { exact: true }).fill(phone)
  await page.getByRole('form', { name: 'Checkout' }).getByLabel(/^Email/).fill(`e2e+checkout${stamp}@example.com`)
  await page.getByLabel('Address', { exact: true }).fill('House 1, Street 2, Test Town')
  await page.getByLabel('City', { exact: true }).fill('Lahore')
  await page.getByLabel('Province', { exact: true }).selectOption('Punjab')
  await page.getByTestId('place-order').click()

  await expect(page).toHaveURL(/\/order\/NX-\d+$/)
  const number = (await page.getByTestId('order-number').textContent())!.trim()
  expect(number).toMatch(/^NX-\d{5,}$/)
  await expect(page.getByTestId('order-item-name').first()).toHaveText(product!.name)

  await page.getByTestId('track-order-link').click()
  await expect(page.getByTestId('tracking-number-heading')).toHaveText(number)
  await expect(page.getByTestId('status-badge').first()).toHaveText('Order placed')

  // Wrong phone: the same 404 as a wrong number
  await page.goto(`/track?number=${number}&phone=03009999998`)
  await expect(page.getByTestId('track-error')).toContainText("We couldn't find an order")
})
