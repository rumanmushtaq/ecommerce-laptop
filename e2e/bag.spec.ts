import { expect, test, type Page } from '@playwright/test'
import { mockApi } from './mock-api'
import { MOUSE, STUDIO } from './mocks/product-fixtures'
import { mockStore, seedBag } from './mocks/product-routes'

const bagButton = (page: Page) => page.getByRole('button', { name: /^Bag, \d+ items$/ }).first()
const drawer = (page: Page) => page.getByRole('dialog', { name: 'Shopping bag' })

const g321 = STUDIO.variants[0]
const g322 = STUDIO.variants[1]
const line = (v: typeof g321, quantity: number, price = v.price) => ({
  variantId: v.id,
  slug: STUDIO.slug,
  productName: STUDIO.name,
  variantName: v.name,
  sku: v.sku,
  image: '/renders/noctis.webp',
  price,
  compareAtPrice: null,
  quantity,
})

test.describe('bag', () => {
  test('adding the same variant twice merges into one line; qty change and remove', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await page.goto('/product/noctis-studio-16')
    await page.getByTestId('add-to-bag').click()
    await page.getByTestId('add-to-bag').click()
    await bagButton(page).click()
    const lines = drawer(page).getByTestId('bag-line')
    await expect(lines).toHaveCount(1)
    await expect(lines.getByTestId('bag-line-qty')).toHaveText('2')
    await expect(drawer(page).getByTestId('bag-subtotal')).toHaveText('Rs 1,610,000')

    await lines.getByRole('button', { name: 'Increase quantity' }).click()
    await expect(lines.getByTestId('bag-line-qty')).toHaveText('3')
    await expect(lines.getByTestId('bag-line-total')).toHaveText('Rs 2,415,000')
    await expect(drawer(page).getByTestId('bag-subtotal')).toHaveText('Rs 2,415,000')
    await lines.getByRole('button', { name: 'Decrease quantity' }).click()
    await lines.getByRole('button', { name: 'Decrease quantity' }).click()
    await expect(lines.getByTestId('bag-line-qty')).toHaveText('1')
    await expect(lines.getByRole('button', { name: 'Decrease quantity' })).toBeDisabled()

    await drawer(page).getByRole('button', { name: `Remove ${STUDIO.name}` }).click()
    await expect(drawer(page).getByText('Your bag is empty')).toBeVisible()
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 0 items')
  })

  test('two different lines, Checkout goes to the checkout page', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await page.goto('/product/noctis-studio-16')
    await page.getByTestId('add-to-bag').click()
    await page.getByTestId('option-color').filter({ hasText: 'Lunar' }).click()
    await page.getByTestId('add-to-bag').click()
    await bagButton(page).click()
    await expect(drawer(page).getByTestId('bag-line')).toHaveCount(2)
    await expect(drawer(page).getByTestId('bag-subtotal')).toHaveText('Rs 1,624,000')
    await drawer(page).getByRole('button', { name: /Checkout/ }).click()
    await expect(page).toHaveURL(/\/checkout$/)
    await expect(drawer(page)).toHaveCount(0)
    await expect(page.getByTestId('summary-line')).toHaveCount(2)
  })

  test('the bag persists across a reload', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await page.goto('/product/noctis-studio-16')
    await page.getByTestId('add-to-bag').click()
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 1 items')
    await page.reload()
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 1 items')
    await page.goto('/')
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 1 items')
  })

  test('the quote applies a new price and drops an unavailable line, with a notice', async ({ page }) => {
    await mockApi(page)
    const calls = await mockStore(page)
    await seedBag(page, [line(g321, 1, 70_000_000), { ...line(g321, 2), variantId: 'var_gone', productName: 'Old Blade 15', sku: 'OLD' }])
    await page.goto('/product/noctis-studio-16')
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 3 items')
    await bagButton(page).click()

    const notice = drawer(page).getByTestId('bag-notice')
    await expect(notice).toContainText('We updated your bag')
    await expect(notice).toContainText('Old Blade 15 is no longer available and was removed.')
    await expect(notice).toContainText(`The price of ${STUDIO.name} has changed`)
    await expect(drawer(page).getByTestId('bag-line')).toHaveCount(1)
    await expect(drawer(page).getByTestId('bag-line-unit')).toContainText('Rs 805,000')
    await expect(drawer(page).getByTestId('bag-subtotal')).toHaveText('Rs 805,000')
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 1 items')
    expect(calls.quotes[0]).toEqual([
      { variantId: g321.id, quantity: 1 },
      { variantId: 'var_gone', quantity: 2 },
    ])
  })

  test('the quote lowers a quantity above stock and caps the stepper', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await seedBag(page, [line(g322, 5)])
    await page.goto('/product/noctis-studio-16')
    await bagButton(page).click()
    await expect(drawer(page).getByTestId('bag-notice')).toContainText('lowered the quantity')
    const row = drawer(page).getByTestId('bag-line')
    await expect(row.getByTestId('bag-line-qty')).toHaveText('3')
    await expect(row.getByRole('button', { name: 'Increase quantity' })).toBeDisabled()
  })

  test('the quote can drop an item that sold out since it was added', async ({ page }) => {
    await mockApi(page)
    await mockStore(page, { quote: (q) => (q.variantId === g321.id ? { ...q, status: 'out_of_stock', quantity: 0, available: 0 } : q) })
    await seedBag(page, [line(g321, 1)])
    await page.goto('/product/noctis-studio-16')
    await bagButton(page).click()
    await expect(drawer(page).getByTestId('bag-notice')).toContainText('no longer available')
    await expect(drawer(page).getByText('Your bag is empty')).toBeVisible()
  })

  test('no notice when nothing changed; quote failure keeps the bag as is', async ({ page }) => {
    await mockApi(page)
    await page.route('**/api/store/bag/quote', (r) => r.abort('connectionrefused'))
    await seedBag(page, [line(g321, 2)])
    await page.goto('/product/noctis-studio-16')
    await bagButton(page).click()
    await expect(drawer(page).getByTestId('bag-line')).toHaveCount(1)
    await expect(drawer(page).getByTestId('bag-subtotal')).toHaveText('Rs 1,610,000')
    await expect(drawer(page).getByTestId('bag-notice')).toHaveCount(0)
  })

  test('free-delivery progress below Rs 100,000', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await page.goto('/product/mx-master-4')
    await page.getByTestId('add-to-bag').click()
    await bagButton(page).click()
    await expect(drawer(page).getByTestId('free-shipping')).toContainText('Add Rs 75,000 more for free express delivery')
    expect(MOUSE.variants[0].price).toBe(2_500_000)
  })

  test('the old landing-page cart is dropped once, the wishlist kept', async ({ page }) => {
    await mockApi(page)
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('legacy-seeded')) {
        localStorage.setItem('noctis-bag-v1', JSON.stringify({ cart: { 'xps-14': 2, 'macbook-pro-16|1|0|0': 1 }, wishlist: ['xps-14'] }))
        sessionStorage.setItem('legacy-seeded', '1')
      }
    })
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Wishlist, 1 items' })).toBeVisible()
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 0 items')
    expect(await page.evaluate(() => localStorage.getItem('noctis-bag-v1'))).toBeNull()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Wishlist, 1 items' })).toBeVisible()
  })
})

test.describe('bag — 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('drawer with lines fits the phone', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await seedBag(page, [line(g321, 1), line(g322, 2)])
    await page.goto('/product/noctis-studio-16')
    await bagButton(page).click()
    await expect(drawer(page).getByTestId('bag-line')).toHaveCount(2)
    const box = (await drawer(page).boundingBox())!
    expect(box.width).toBeLessThanOrEqual(390.5)
  })
})
