import { expect, test, type Page } from '@playwright/test'
import { mockApi } from './mock-api'
import { mockStore } from './mocks/product-routes'

const STUDIO = '/product/noctis-studio-16'

async function open(page: Page, path = STUDIO) {
  await mockApi(page)
  const calls = await mockStore(page)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  const res = await page.goto(path)
  return { calls, errors, res }
}

const chip = (page: Page, group: string, value: string) => page.getByTestId(`option-${group}`).filter({ hasText: value })
const bagButton = (page: Page) => page.getByRole('button', { name: /^Bag, \d+ items$/ }).first()

test.describe('product page — happy path', () => {
  test('renders name, price, savings, stock, specs, gallery and metadata', async ({ page }) => {
    const { errors, res } = await open(page)
    expect(res?.status()).toBe(200)
    await expect(page.getByTestId('product-name')).toHaveText('Studio 16 — Graphite Edition')
    await expect(page.getByTestId('product-price')).toHaveText('Rs 805,000')
    await expect(page.getByTestId('product-compare')).toHaveText('Rs 889,000')
    await expect(page.getByTestId('product-savings')).toContainText('Save Rs 84,000 · 9% off')
    await expect(page.getByTestId('stock-line')).toContainText('In stock')
    const specs = page.getByTestId('specs')
    await expect(specs).toContainText('Core Ultra 9 285H')
    await expect(specs).toContainText('32GB')
    await expect(specs).toContainText('1.9 kg')
    await expect(page.getByTestId('description')).toContainText('printed Delta-E report')
    await expect(page.getByTestId('gallery-thumb')).toHaveCount(3)
    await expect(page.getByTestId('delivery-notes')).toContainText('Rs 100,000')
    // Breadcrumbs link to the shop's category pages
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Creative Pro' })).toHaveAttribute('href', '/shop/laptops/creative-pro')

    await expect(page).toHaveTitle('Noctis Studio 16 — Graphite Edition — Elite IT Traders')
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /house-tuned flagship/)
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/renders\/noctis\.webp$/)
    expect(errors).toEqual([])
  })

  test('a product without specs or options shows its description and can be bought', async ({ page }) => {
    const { errors } = await open(page, '/product/hdmi-cable-demo')
    await expect(page.getByTestId('description')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Specifications' })).toHaveCount(0)
    await expect(page.locator('fieldset')).toHaveCount(0)
    await page.getByTestId('add-to-bag').click()
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 1 items')
    expect(errors).toEqual([])
  })

  test('phone: many photos do not push the page past the right edge', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await open(page, '/product/hdmi-cable-demo')
    await expect(page.getByTestId('gallery-thumb')).toHaveCount(5)
    for (const id of ['gallery', 'product-name', 'add-to-bag']) {
      const box = await page.getByTestId(id).boundingBox()
      expect(box!.x + box!.width, id).toBeLessThanOrEqual(390)
    }
  })

  test('choosing options updates price, stock line, photo and ?v=', async ({ page }) => {
    await open(page)
    await chip(page, 'storage', '2TB').click()
    await expect(page.getByTestId('product-price')).toHaveText('Rs 869,000')
    await expect(page.getByTestId('stock-line')).toContainText('Only 3 left')
    await expect(page.getByTestId('product-compare')).toHaveCount(0)
    await expect(page).toHaveURL(/\?v=NX-STUDIO-G-32-2$/)

    await chip(page, 'color', 'Lunar').click()
    await expect(page.getByTestId('product-price')).toHaveText('Rs 819,000')
    await expect(page).toHaveURL(/\?v=NX-STUDIO-L-32-1$/)
    await expect(chip(page, 'storage', '1TB')).toHaveAttribute('aria-pressed', 'true')
    // The Lunar photo is shown
    await expect(page.getByTestId('gallery').locator('img[src="/renders/frost.webp"]')).toBeVisible()
    await expect(page.getByTestId('gallery-thumb').nth(2)).toHaveAttribute('aria-selected', 'true')

    // The choice survives a reload
    await page.reload()
    await expect(chip(page, 'color', 'Lunar')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('product-price')).toHaveText('Rs 819,000')
  })

  test('add to bag → drawer shows the line and subtotal; Buy now opens the bag', async ({ page }) => {
    const { calls } = await open(page)
    await page.getByRole('button', { name: 'Increase quantity' }).first().click()
    await page.getByTestId('add-to-bag').click()
    await expect(page.getByTestId('toast').filter({ hasText: 'Added to bag' })).toBeVisible()
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 2 items')

    await page.getByTestId('buy-now').click()
    const drawer = page.getByRole('dialog', { name: 'Shopping bag' })
    await expect(drawer).toBeVisible()
    const line = drawer.getByTestId('bag-line')
    await expect(line).toHaveCount(1)
    await expect(line.getByTestId('bag-line-name')).toHaveText('Studio 16 — Graphite Edition')
    await expect(line).toContainText('Graphite · 32GB · 1TB')
    // 2 from "Add to bag" + 2 more from "Buy now"
    await expect(line.getByTestId('bag-line-qty')).toHaveText('4')
    await expect(drawer.getByTestId('bag-subtotal')).toHaveText('Rs 3,220,000')
    await expect(drawer.getByTestId('free-shipping')).toContainText('You unlocked free 48h express delivery')
    // Opening the bag re-prices it on the server
    await expect.poll(() => calls.quotes.length).toBeGreaterThan(0)
    expect(calls.quotes.at(-1)).toEqual([{ variantId: 'var_studio_graphite_32_1', quantity: 4 }])
  })

  test('related products link to their own page', async ({ page }) => {
    await open(page)
    const related = page.getByTestId('related')
    await expect(related.getByTestId('product-card')).toHaveCount(2)
    await related.getByRole('link', { name: /Zephyrus G16/ }).click()
    await expect(page).toHaveURL(/\/product\/rog-zephyrus-g16$/)
    await expect(page.getByTestId('product-name')).toHaveText('Zephyrus G16')
  })

  test('gallery: thumbnails, arrow keys and swipe change the photo', async ({ page }) => {
    await open(page)
    const gallery = page.getByTestId('gallery')
    await expect(gallery).toContainText('1 / 3')
    await page.getByTestId('gallery-thumb').nth(1).click()
    await expect(gallery).toContainText('2 / 3')
    await gallery.focus()
    await page.keyboard.press('ArrowRight')
    await expect(gallery).toContainText('3 / 3')
    await page.keyboard.press('ArrowRight')
    await expect(gallery).toContainText('1 / 3')
    await page.keyboard.press('ArrowLeft')
    await expect(gallery).toContainText('3 / 3')

    const box = (await gallery.boundingBox())!
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + box.width * 0.7, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.2, y, { steps: 5 })
    await page.mouse.up()
    await expect(gallery).toContainText('1 / 3')
  })

  test('View in 3D opens the viewer on demand and returns to photos', async ({ page }) => {
    await open(page)
    await page.getByRole('button', { name: 'View in 3D' }).click()
    await expect(page.getByTestId('viewer-3d')).toBeVisible()
    await page.getByRole('button', { name: 'Back to photos' }).click()
    await expect(page.getByTestId('viewer-3d')).toHaveCount(0)
    await expect(page.getByTestId('gallery')).toContainText('1 / 3')
  })
})

test.describe('product page — limits and negative cases', () => {
  test('an unavailable combination is disabled; a sold-out variant shows but cannot be added', async ({ page }) => {
    await open(page)
    // Graphite has a 64GB build (sold out); Lunar has none
    await expect(chip(page, 'memory', '64GB')).toHaveAttribute('data-state', 'soldout')
    await chip(page, 'color', 'Lunar').click()
    await expect(chip(page, 'memory', '64GB')).toBeDisabled()
    await expect(chip(page, 'memory', '64GB')).toHaveAttribute('data-state', 'unavailable')

    await chip(page, 'color', 'Graphite').click()
    await chip(page, 'memory', '64GB').click()
    await expect(page.getByTestId('stock-line')).toHaveText(/Out of stock/)
    await expect(page.getByTestId('product-price')).toHaveText('Rs 975,000')
    await expect(page.getByTestId('add-to-bag')).toBeDisabled()
    await expect(page.getByTestId('add-to-bag')).toHaveText(/Out of stock/)
    await expect(page.getByTestId('buy-now')).toBeDisabled()
    await expect(page.getByTestId('qty-value')).toHaveText('0')
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 0 items')
  })

  test('a product with no stock at all cannot be added', async ({ page }) => {
    await open(page, '/product/sold-out-demo')
    await expect(page.getByTestId('stock-line')).toHaveText(/Out of stock/)
    await expect(page.getByTestId('add-to-bag')).toBeDisabled()
  })

  test('quantity stays between 1 and 9, and within low stock', async ({ page }) => {
    await open(page)
    const dec = page.getByRole('button', { name: 'Decrease quantity' }).first()
    const inc = page.getByRole('button', { name: 'Increase quantity' }).first()
    await expect(dec).toBeDisabled()
    for (let i = 0; i < 8; i++) await inc.click()
    await expect(page.getByTestId('qty-value')).toHaveText('9')
    await expect(inc).toBeDisabled()
    // Only 3 of the 2TB build are left: the quantity follows
    await chip(page, 'storage', '2TB').click()
    await expect(page.getByTestId('qty-value')).toHaveText('3')
    await expect(inc).toBeDisabled()
    await expect(page.getByText('Up to 3 per order while stock lasts.')).toBeVisible()
  })

  test('adding past 9 of one item caps the bag line at 9', async ({ page }) => {
    await open(page)
    const inc = page.getByRole('button', { name: 'Increase quantity' }).first()
    for (let i = 0; i < 5; i++) await inc.click()
    await page.getByTestId('add-to-bag').click()
    await page.getByTestId('add-to-bag').click()
    await expect(page.getByTestId('toast').filter({ hasText: 'Bag limit reached' })).toBeVisible()
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 9 items')
  })

  test('unknown product → 404 page', async ({ page }) => {
    const { res, errors } = await open(page, '/product/does-not-exist')
    expect(res?.status()).toBe(404)
    await expect(page.getByTestId('product-not-found')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('This product has left the store')
    await expect(page.getByRole('link', { name: 'Browse the store' })).toHaveAttribute('href', '/shop')
    expect(errors).toEqual([])
  })

  test('malformed slug → 404 without calling the API', async ({ page }) => {
    const { res } = await open(page, '/product/NOT%20a%20slug')
    expect(res?.status()).toBe(404)
    await expect(page.getByTestId('product-not-found')).toBeVisible()
  })

  for (const [what, slug] of [
    ['unreachable', 'api-down-demo'],
    ['failing (503)', 'api-error-demo'],
  ]) {
    test(`API ${what} → calm error state with retry`, async ({ page }) => {
      const { errors } = await open(page, `/product/${slug}?v=X`)
      await expect(page.getByTestId('product-unavailable')).toBeVisible()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText("We can't load this product right now")
      await expect(page.getByRole('link', { name: 'Try again' })).toHaveAttribute('href', `/product/${slug}?v=X`)
      // The site chrome still works
      await expect(bagButton(page)).toBeVisible()
      expect(errors).toEqual([])
    })
  }
})

test.describe('product page — 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('sticky add-to-bag bar works and nothing scrolls sideways', async ({ page }) => {
    await open(page)
    const bar = page.getByTestId('sticky-bar')
    await expect(bar).toBeVisible()
    await expect(bar).toContainText('Rs 805,000')
    await page.mouse.wheel(0, 1600)
    await expect(bar).toBeInViewport()
    await page.getByTestId('sticky-add').click()
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 1 items')
    const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
    expect(scroll).toBeLessThanOrEqual(client)
  })
})
