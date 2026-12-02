import { expect, test, type Page } from '@playwright/test'
import { mockStoreApi, queryProducts, setStoreServerDown } from './mocks/store-api'

/** Shop page: negative paths, edge cases and the mobile layout. */

const cards = (page: Page) => page.getByTestId('product-card')
const resultCount = (page: Page) => page.getByTestId('result-count')

test.describe('shop — negative', () => {
  test('nothing matches → empty state → Clear filters', async ({ page }) => {
    await mockStoreApi(page)
    await page.goto('/shop/laptops?q=zzzz&brand=apple')
    await expect(page.getByTestId('empty-state')).toContainText('No laptops match “zzzz”')
    await expect(resultCount(page)).toHaveText('0 products for “zzzz”')
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await expect(page).toHaveURL(/\/shop\/laptops$/)
    await expect(resultCount(page)).toHaveText('40 products')
    await expect(cards(page).first()).toBeVisible()
  })

  test.describe('API down', () => {
    // The server render reads the same mock over HTTP: take it down too, and always bring it back
    test.beforeEach(() => setStoreServerDown(true))
    test.afterEach(() => setStoreServerDown(false))

    test('calm error, then recovers when a filter is cleared', async ({ page }) => {
      const store = await mockStoreApi(page)
      store.down = true
      // A query nobody has asked for yet, so no cached server response can fill it
      await page.goto(`/shop?q=offline${Date.now()}`)
      const error = page.getByTestId('error-state')
      await expect(error).toBeVisible()
      await expect(error).toContainText('The store is taking a short break')
      await expect(resultCount(page)).toHaveText('Results unavailable')

      store.down = false
      await page.getByRole('button', { name: 'Clear all' }).click()
      await expect(page).toHaveURL(/\/shop$/)
      await expect(resultCount(page)).toHaveText('60 products')
      await expect(error).toHaveCount(0)
    })

    test('Try again refetches after an outage', async ({ page }) => {
      const store = await mockStoreApi(page)
      store.down = true
      await page.goto(`/shop?q=retry${Date.now()}`)
      await expect(page.getByTestId('error-state')).toBeVisible()
      store.down = false
      await page.getByRole('button', { name: 'Try again' }).click()
      await expect(page.getByTestId('error-state')).toHaveCount(0)
      await expect(page.getByTestId('empty-state')).toBeVisible() // the query really matches nothing
    })
  })

  test('facets failing still shows products', async ({ page }) => {
    let fail = false
    await mockStoreApi(page, {
      overrides: { 'GET /store/facets': () => (fail ? { status: 500, body: { statusCode: 500, code: 'INTERNAL', message: 'boom' } } : undefined) },
    })
    await page.goto('/shop')
    await expect(cards(page).first()).toBeVisible()
    fail = true
    await page.getByRole('complementary', { name: 'Filters' }).getByRole('switch', { name: /In stock only/ }).click()
    await expect(page).toHaveURL(/stock=1/)
    await expect(resultCount(page)).toHaveText(`${queryProducts(new URLSearchParams('stock=1')).total} products`)
    await expect(page.getByRole('complementary', { name: 'Filters' })).toContainText('Filter counts are unavailable')
  })

  test('next page failing shows an inline retry', async ({ page }) => {
    let fail = true
    await mockStoreApi(page, {
      overrides: {
        'GET /store/products': (c) => (c.query.get('page') === '2' && fail ? { status: 503, body: { statusCode: 503, code: 'UNAVAILABLE', message: 'down' } } : undefined),
      },
    })
    await page.goto('/shop')
    await expect(cards(page).first()).toBeVisible()
    for (let i = 0; i < 30 && !(await page.getByText('We couldn’t load more products.').isVisible()); i++) {
      await page.mouse.wheel(0, 800)
      await page.waitForTimeout(100)
    }
    await expect(page.getByRole('alert').filter({ hasText: 'load more' })).toBeVisible()
    fail = false
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByText('We couldn’t load more products.')).toHaveCount(0)
    await expect(page.locator('[data-index="30"]')).toBeAttached()
  })

  test('sold-out card cannot be added', async ({ page }) => {
    await mockStoreApi(page)
    await page.goto('/shop/laptops/gaming')
    const sold = cards(page).filter({ has: page.getByTestId('badge-out') }).first()
    await expect(sold.getByRole('button', { name: /out of stock/ })).toBeDisabled()
    await expect(sold.getByRole('button', { name: /out of stock/ })).toHaveText('Sold out')
  })
})

test.describe('shop — edge', () => {
  test('malformed query values are ignored, not errors', async ({ page }) => {
    await mockStoreApi(page)
    await page.goto('/shop?sort=bogus&min=abc&rating=9&brand=NOT%20A%20SLUG&stock=maybe')
    await expect(resultCount(page)).toHaveText('60 products')
    await expect(page.getByTestId('filter-chip')).toHaveCount(0)
    await expect(page.getByLabel('Sort by')).toHaveValue('featured')
  })

  test('min above max is swapped', async ({ page }) => {
    await mockStoreApi(page)
    await page.goto('/shop?min=60000000&max=40000000')
    const n = queryProducts(new URLSearchParams('min=40000000&max=60000000')).total
    await expect(resultCount(page)).toHaveText(`${n} products`)
    await expect(page.getByTestId('filter-chip')).toHaveText(['Rs 400,000 – Rs 600,000'])
  })

  test('brand list search narrows the checkboxes', async ({ page }) => {
    await mockStoreApi(page)
    await page.goto('/shop')
    const brand = page.getByRole('complementary', { name: 'Filters' }).getByTestId('filter-brand')
    await brand.getByLabel('Search brands').fill('son')
    await expect(brand.getByRole('checkbox')).toHaveCount(1)
    await expect(brand).toContainText('Sony')
    await brand.getByLabel('Search brands').fill('qqq')
    await expect(brand).toContainText('No brand matches')
  })

  test('typing a price fast makes one history entry', async ({ page }) => {
    await mockStoreApi(page)
    await page.goto('/shop')
    await expect(cards(page).first()).toBeVisible()
    const box = page.getByRole('complementary', { name: 'Filters' }).getByRole('textbox', { name: 'Minimum price', exact: true })
    await box.pressSequentially('300000', { delay: 30 })
    await expect(page).toHaveURL(/\/shop\?min=30000000$/)
    await box.press('Backspace') // 30000 → a second debounced write in the same typing run
    await expect(page).toHaveURL(/\/shop\?min=3000000$/)
    await page.goBack()
    // the whole typing run is one entry: back returns to the unfiltered shop
    await expect(page).toHaveURL(/\/shop$/)
    await expect(resultCount(page)).toHaveText('60 products')
    await expect(box).toHaveValue('')
  })
})

test('grid columns follow the breakpoints: 1 / 2 / 3 / 4', async ({ page }) => {
  await mockStoreApi(page)
  await page.goto('/shop')
  await expect(cards(page).first()).toBeVisible()
  for (const [width, cols] of [
    [390, 1],
    [640, 2],
    [1024, 3],
    [1440, 4],
  ]) {
    await page.setViewportSize({ width, height: 900 })
    await page.evaluate(() => window.scrollTo(0, 0))
    // cards of the first row share a top edge; every row is full
    await expect
      .poll(() =>
        cards(page).evaluateAll((els) => {
          const top = els[0].getBoundingClientRect().top
          return els.filter((e) => Math.abs(e.getBoundingClientRect().top - top) < 2).length
        }),
      )
      .toBe(cols)
    const rowOf = await page.locator('[data-index]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
    expect(new Set(rowOf.slice(0, cols)).size).toBe(1)
  }
})

test.describe('shop — mobile 390px', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('drawer filters, Show N results, no horizontal scroll, focus returns', async ({ page }) => {
    await mockStoreApi(page)
    await page.goto('/shop/laptops')
    await expect(cards(page).first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await expect(page.getByRole('complementary', { name: 'Filters' })).toBeHidden()

    const open = page.getByTestId('open-filters')
    await open.click()
    const dialog = page.getByRole('dialog', { name: 'Filters' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Close filters' })).toBeFocused()
    await dialog.getByTestId('brand-asus').click()
    await expect(page).toHaveURL(/brand=asus/)
    const n = queryProducts(new URLSearchParams('category=laptops&brand=asus')).total
    await expect(dialog.getByRole('button', { name: `Show ${n} results` })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await dialog.getByRole('button', { name: `Show ${n} results` }).click()
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
    await expect(open).toContainText('1')
    await expect(resultCount(page)).toHaveText(`${n} products`)

    await open.click()
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
  })

  test('one column grid and no horizontal scroll on /shop', async ({ page }) => {
    await mockStoreApi(page)
    await page.goto('/shop')
    await expect(cards(page).first()).toBeVisible()
    const [a, b] = await cards(page).evaluateAll((els) => els.slice(0, 2).map((e) => e.getBoundingClientRect().left))
    expect(Math.abs(a - b)).toBeLessThan(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
})
