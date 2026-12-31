import { expect, test, type Locator, type Page } from '@playwright/test'
import { mockApi } from './mock-api'
import { mockStore } from './mocks/product-routes'

const bagButton = (page: Page) => page.getByRole('button', { name: /^Bag, \d+ items$/ }).first()
const addStudio = (page: Page) => page.getByRole('button', { name: 'Add Noctis Studio 16 — Graphite Edition to bag', exact: true })

/** Cards further down are built as the visitor gets close: scroll through the products until this one is there. */
async function scrollToCard(page: Page, card: Locator) {
  const slots = page.getByTestId('card-slot')
  for (let i = 0; i < (await slots.count()) && !(await card.count()); i += 3) {
    await slots.nth(i).scrollIntoViewIfNeeded()
    await page.waitForTimeout(250)
  }
  await card.scrollIntoViewIfNeeded()
}

test.describe('landing → real products', () => {
  test('"Add to bag" on a landing card adds the real first in-stock variant (no API call on first paint)', async ({ page }) => {
    await mockApi(page)
    const calls = await mockStore(page)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    expect(calls.products).toEqual([])

    await addStudio(page).scrollIntoViewIfNeeded()
    await addStudio(page).click()
    await expect(page.getByTestId('toast').filter({ hasText: 'Added to bag' })).toContainText('Noctis Studio 16 — Graphite Edition · Graphite · 32GB · 1TB')
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 1 items')
    expect(calls.products).toEqual(['noctis-studio-16'])

    // A second click reuses the cached product
    // The button confirms with "Added", then returns to "Add to bag"
    await expect(addStudio(page)).toContainText('Added')
    await expect(addStudio(page)).toHaveText('Add to bag', { timeout: 5000 })
    await addStudio(page).click()
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 2 items')
    expect(calls.products).toEqual(['noctis-studio-16'])

    // The landing navbar hides while scrolling down; scroll back up like a shopper would, then open the bag
    await page.mouse.wheel(0, -4000)
    await expect(bagButton(page)).toBeInViewport()
    await bagButton(page).click()
    const drawer = page.getByRole('dialog', { name: 'Shopping bag' })
    await expect(drawer.getByTestId('bag-line')).toHaveCount(1)
    await expect(drawer.getByTestId('bag-line')).toContainText('Graphite · 32GB · 1TB')
    await expect(drawer.getByTestId('bag-subtotal')).toHaveText('Rs 1,610,000')
    expect(errors).toEqual([])
  })

  test('store down: landing "Add to bag" shows a calm toast and adds nothing', async ({ page }) => {
    await mockApi(page)
    await mockStore(page, { productStatus: 503 })
    await page.goto('/')
    await addStudio(page).scrollIntoViewIfNeeded()
    await addStudio(page).click()
    await expect(page.getByTestId('toast').filter({ hasText: "Couldn't add to bag" })).toBeVisible()
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 0 items')
  })

  test('a product the store no longer sells: calm toast', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await page.goto('/')
    // xps-14 is on the landing page but not in the store fixtures → 404
    const add = page.getByRole('button', { name: /^Add Dell XPS 14.* to bag$/ })
    await scrollToCard(page, add)
    await add.click()
    await expect(page.getByTestId('toast').filter({ hasText: 'No longer available' })).toBeVisible()
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 0 items')
  })

  test('landing product names link to /product/<slug>', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await page.goto('/')
    const link = page.getByTestId('landing-product-link').filter({ hasText: 'Studio 16 — Graphite Edition' })
    await expect(link).toHaveAttribute('href', '/product/noctis-studio-16')
    await link.scrollIntoViewIfNeeded()
    await link.click()
    await expect(page).toHaveURL(/\/product\/noctis-studio-16$/)
    await expect(page.getByTestId('product-name')).toHaveText('Studio 16 — Graphite Edition')
  })

  test('navbar: Shop → /shop, categories → /shop/<category>; Explore Collection → /shop', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Primary' })
    await expect(nav.getByRole('link', { name: 'Shop', exact: true })).toHaveAttribute('href', '/shop')
    await nav.getByRole('button', { name: 'Categories' }).click()
    await expect(page.locator('header a[href="/shop/laptops/gaming"]')).toBeVisible()
    await expect(page.locator('header a[href="/shop/monitors"]')).toBeVisible()
    await nav.getByRole('button', { name: 'Categories' }).click()
    await page.getByRole('button', { name: 'Explore Collection' }).click()
    await expect(page).toHaveURL(/\/shop$/)
  })

  test('product page navbar: section links point back to the landing page', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await page.goto('/product/noctis-studio-16')
    const nav = page.getByRole('navigation', { name: 'Primary' })
    await expect(nav.getByRole('link', { name: 'Deals' })).toHaveAttribute('href', '/#offers')
    await expect(page.getByRole('link', { name: 'Elite IT Traders home' })).toHaveAttribute('href', '/')
  })
})

test.describe('search palette', () => {
  async function openPalette(page: Page) {
    await mockApi(page)
    const calls = await mockStore(page)
    await page.goto('/')
    await page.getByRole('button', { name: /Search laptops/ }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Search the store' })
    await expect(dialog).toBeVisible()
    return { calls, dialog, input: dialog.getByRole('textbox', { name: 'Search the store' }) }
  }

  test('suggestions → product page', async ({ page }) => {
    const { dialog, input, calls } = await openPalette(page)
    await input.fill('zeph')
    await expect(dialog.getByTestId('suggest-product')).toHaveCount(2)
    expect(calls.suggest).toContain('zeph')
    await dialog.getByTestId('suggest-product').filter({ hasText: 'Zephyrus G16' }).click()
    await expect(page).toHaveURL(/\/product\/rog-zephyrus-g16$/)
    await expect(page.getByTestId('product-name')).toHaveText('Zephyrus G16')
  })

  test('category and brand suggestions link into the shop', async ({ page }) => {
    const { dialog, input } = await openPalette(page)
    await input.fill('asus')
    await expect(dialog.getByTestId('suggest-category')).toContainText('Gaming')
    await dialog.getByTestId('suggest-category').click()
    await expect(page).toHaveURL(/\/shop\/laptops\/gaming$/)

    await page.goto('/')
    await page.getByRole('button', { name: /Search laptops/ }).first().click()
    await page.getByRole('textbox', { name: 'Search the store' }).fill('asus')
    await page.getByTestId('suggest-brand').click()
    await expect(page).toHaveURL(/\/shop\?brand=asus-rog$/)
  })

  test('Enter searches the whole shop; arrow keys pick a suggestion', async ({ page }) => {
    const { dialog, input } = await openPalette(page)
    await input.fill('oled 240hz')
    await expect(dialog.getByTestId('suggest-product').first()).toBeVisible()
    await input.press('Enter')
    await expect(page).toHaveURL(/\/shop\?q=oled\+240hz$/)

    await page.goto('/')
    await page.getByRole('button', { name: /Search laptops/ }).first().click()
    const box = page.getByRole('textbox', { name: 'Search the store' })
    await box.fill('zeph')
    await expect(page.getByTestId('suggest-product').first()).toBeVisible()
    await box.press('ArrowDown')
    // wait until the first suggestion is really highlighted, so Enter opens it rather than searching
    await expect(box).toHaveAttribute('aria-activedescendant', 'search-opt-0')
    await box.press('Enter')
    // first visit to a product page renders on the server; allow for a slow machine
    await expect(page).toHaveURL(/\/product\/rog-zephyrus-g16$/, { timeout: 30_000 })
  })

  test('one letter asks nothing; suggestions down still lets Enter search', async ({ page }) => {
    await mockApi(page)
    await page.route('**/api/store/suggest**', (r) => r.fulfill({ status: 503, body: '' }))
    await page.goto('/')
    await page.getByRole('button', { name: /Search laptops/ }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Search the store' })
    const box = dialog.getByRole('textbox', { name: 'Search the store' })
    await box.fill('z')
    await expect(dialog).toContainText('Type at least two letters')
    await box.fill('zeph')
    await expect(dialog).toContainText('Suggestions are taking a break')
    await box.press('Enter')
    await expect(page).toHaveURL(/\/shop\?q=zeph$/)
  })
})
