import { expect, test, type Page } from '@playwright/test'
import { mockStoreApi, queryProducts } from './mocks/store-api'

/**
 * Shop page, happy + positive paths. Browser calls are answered by mockStoreApi (page.route); the server render
 * of the first page reads the same fixture through the API_URL mock (e2e/mocks/store-server.ts). Tests pass whether
 * or not the server render had data (the page then loads its first page in the browser).
 */

const totalFor = (qs: string) => queryProducts(new URLSearchParams(qs)).total
const cards = (page: Page) => page.getByTestId('product-card')
const resultCount = (page: Page) => page.getByTestId('result-count')
const expectCount = (page: Page, n: number) => expect(resultCount(page)).toHaveText(new RegExp(`^${n.toLocaleString('en-US')} products?`))
const rupees = (text: string) => Number(text.replace(/[^\d]/g, ''))

async function open(page: Page, path: string) {
  const store = await mockStoreApi(page)
  await page.goto(path)
  await expect(cards(page).first()).toBeVisible()
  // wait for hydration so the first click on a filter isn't swallowed
  await expect(page.locator('[data-ready="true"]')).toHaveCount(1)
  return store
}

test.describe('shop — happy path', () => {
  test('all products → category tile → subcategory pill', async ({ page }) => {
    await open(page, '/shop')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('All products')
    await expectCount(page, 60)
    await expect(page.getByTestId('category-tile-laptops')).toContainText('40 items')

    await page.getByTestId('category-tile-laptops').click()
    await expect(page).toHaveURL(/\/shop\/laptops$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Laptops')
    await expectCount(page, 40)
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Laptops')

    await page.getByTestId('subcategory-pill-gaming').click()
    await expect(page).toHaveURL(/\/shop\/laptops\/gaming$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gaming')
    await expectCount(page, 14)
  })

  test('pretty path /shop/laptops/gaming renders the subcategory', async ({ page }) => {
    await open(page, '/shop/laptops/gaming')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gaming')
    await expectCount(page, 14)
    await expect(page.getByTestId('subcategory-pill-gaming')).toHaveAttribute('aria-current', 'page')
    await expect(page).toHaveTitle(/Gaming|Shop/)
  })

  test('card shows brand, highlights, rating, price + compare-at and adds to bag', async ({ page }) => {
    await open(page, '/shop/laptops/gaming')
    const first = cards(page).first()
    const slug = await first.getAttribute('data-slug')
    await expect(first.getByRole('link')).toHaveAttribute('href', `/product/${slug}`)
    await expect(first.getByRole('list', { name: 'Highlights' }).getByRole('listitem').first()).toBeVisible()
    await expect(first.getByTestId('card-price')).toContainText('Rs ')
    await first.getByRole('button', { name: /^Add .* to bag$/ }).click()
    await expect(first.getByRole('button', { name: /to bag$/ })).toContainText('Added')
    const saved = await page.evaluate(() => localStorage.getItem('noctis-bag-v2'))
    expect(saved).toContain(`var_${slug}`)
  })
})

test.describe('shop — filters', () => {
  test('brand filter updates URL and results; two brands are OR', async ({ page }) => {
    await open(page, '/shop/laptops')
    const sidebar = page.getByRole('complementary', { name: 'Filters' })
    await sidebar.getByTestId('brand-asus').click()
    await expect(page).toHaveURL(/\/shop\/laptops\?brand=asus$/)
    await expectCount(page, totalFor('category=laptops&brand=asus'))
    for (const t of await cards(page).allTextContents()) expect(t).toContain('ASUS ROG')

    await sidebar.getByTestId('brand-razer').click()
    await expect(page).toHaveURL(/brand=asus%2Crazer|brand=asus,razer/)
    const both = totalFor('category=laptops&brand=asus,razer')
    expect(both).toBe(totalFor('category=laptops&brand=asus') + totalFor('category=laptops&brand=razer'))
    await expectCount(page, both)
    for (const t of await cards(page).allTextContents()) expect(t).toMatch(/ASUS ROG|Razer/)
  })

  test('spec filter (memory) and number spec (screen size)', async ({ page }) => {
    await open(page, '/shop/laptops')
    const memory = page.getByRole('complementary', { name: 'Filters' }).getByTestId('filter-spec-memory')
    await memory.getByText('64GB', { exact: true }).click()
    await expect(page).toHaveURL(/f\.memory=64GB/)
    await expectCount(page, totalFor('category=laptops&f.memory=64GB'))

    const screen = page.getByRole('complementary', { name: 'Filters' }).getByTestId('filter-spec-screen_size')
    await screen.getByLabel('Screen size minimum').fill('16')
    await expect(page).toHaveURL(/f\.screen_size=16\.\./)
    await expectCount(page, totalFor('category=laptops&f.memory=64GB&f.screen_size=16..'))
  })

  test('price range in rupees is stored as paisa and bounds every result', async ({ page }) => {
    await open(page, '/shop/laptops')
    const price = page.getByRole('complementary', { name: 'Filters' }).getByTestId('filter-price')
    await price.getByRole('textbox', { name: 'Minimum price', exact: true }).fill('450000')
    await price.getByRole('textbox', { name: 'Maximum price', exact: true }).fill('600000')
    await expect(page).toHaveURL(/min=45000000&max=60000000/)
    const n = totalFor('category=laptops&min=45000000&max=60000000')
    expect(n).toBeGreaterThan(0)
    await expectCount(page, n)
    for (const t of await page.getByTestId('card-price').allTextContents()) {
      const p = rupees(t.split('Rs ')[1])
      expect(p).toBeGreaterThanOrEqual(450000)
      expect(p).toBeLessThanOrEqual(600000)
    }
    await expect(page.getByTestId('filter-chip')).toHaveText(['Rs 450,000 – Rs 600,000'])
  })

  test('in-stock toggle hides sold-out products', async ({ page }) => {
    await open(page, '/shop/laptops/gaming')
    await expect(page.getByTestId('badge-out').first()).toBeVisible()
    await page.getByRole('complementary', { name: 'Filters' }).getByRole('switch', { name: /In stock only/ }).click()
    await expect(page).toHaveURL(/stock=1/)
    await expectCount(page, totalFor('category=laptops&subcategory=gaming&stock=1'))
    await expect(page.getByTestId('badge-out')).toHaveCount(0)
  })

  test('rating filter', async ({ page }) => {
    await open(page, '/shop/laptops')
    await page.getByRole('complementary', { name: 'Filters' }).getByRole('radio', { name: /^4.*& up/ }).check()
    await expect(page).toHaveURL(/rating=4/)
    await expectCount(page, totalFor('category=laptops&rating=4'))
  })

  test('sort by price, low to high', async ({ page }) => {
    await open(page, '/shop/laptops')
    await page.getByLabel('Sort by').selectOption('price_asc')
    await expect(page).toHaveURL(/sort=price_asc/)
    const expected = queryProducts(new URLSearchParams('category=laptops&sort=price_asc&pageSize=3')).items.map((i) => i.slug)
    await expect.poll(async () => (await cards(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-slug')))).slice(0, 3)).toEqual(expected)
    const prices = (await page.getByTestId('card-price').allTextContents()).map((t) => rupees(t.split('Rs ')[1]))
    expect([...prices].sort((a, b) => a - b)).toEqual(prices)
  })
})

test.describe('shop — search', () => {
  test('suggestions while typing, Enter searches', async ({ page }) => {
    const store = await open(page, '/shop')
    const box = page.getByRole('combobox', { name: 'Search products' })
    await box.fill('zeph')
    await expect(page.getByRole('option', { name: /Zephyrus G16/ })).toBeVisible()
    await expect(box).toHaveAttribute('aria-expanded', 'true')
    expect(store.callsTo('GET /store/suggest').at(-1)?.query.get('q')).toBe('zeph')

    await box.fill('oled')
    await box.press('Enter')
    await expect(page).toHaveURL(/\/shop\?q=oled$/)
    await expectCount(page, totalFor('q=oled'))
    await expect(resultCount(page)).toContainText('for “oled”')
    await expect(page.getByRole('listbox')).toHaveCount(0)
  })

  test('arrow keys + Enter on a category suggestion opens it', async ({ page }) => {
    await open(page, '/shop')
    const box = page.getByRole('combobox', { name: 'Search products' })
    await box.fill('gam')
    await expect(page.getByRole('option', { name: /Gaming/ })).toBeVisible()
    await box.press('ArrowDown')
    await expect(page.getByRole('option', { name: /Gaming/ })).toHaveAttribute('aria-selected', 'true')
    await box.press('Enter')
    await expect(page).toHaveURL(/\/shop\/laptops\/gaming$/)
    await expectCount(page, 14)
  })
})

test.describe('shop — chips, clear, history, deep links', () => {
  test('chips remove one filter; Clear all keeps the category', async ({ page }) => {
    await open(page, '/shop/laptops?brand=asus,razer&stock=1&q=rtx')
    const chips = page.getByTestId('filter-chip')
    await expect(chips).toHaveText(['“rtx”', 'ASUS ROG', 'Razer', 'In stock'])
    await page.getByRole('button', { name: 'Remove filter: ASUS ROG' }).click()
    await expect(page).toHaveURL(/brand=razer&stock=1&q=rtx$/)
    await expectCount(page, totalFor('category=laptops&brand=razer&stock=1&q=rtx'))
    await expect(page.getByRole('combobox', { name: 'Search products' })).toHaveValue('rtx')

    await page.getByRole('button', { name: 'Remove filter: “rtx”' }).click()
    await expect(page.getByRole('combobox', { name: 'Search products' })).toHaveValue('')

    await page.getByRole('button', { name: 'Clear all' }).click()
    await expect(page).toHaveURL(/\/shop\/laptops$/)
    await expect(chips).toHaveCount(0)
    await expectCount(page, 40)
  })

  test('back button restores the previous filters', async ({ page }) => {
    await open(page, '/shop')
    await page.getByTestId('category-tile-laptops').click()
    await expectCount(page, 40)
    await page.getByRole('complementary', { name: 'Filters' }).getByTestId('brand-asus').click()
    await expectCount(page, 5)
    await page.getByLabel('Sort by').selectOption('top_rated')
    await expect(page).toHaveURL(/brand=asus&sort=top_rated/)

    await page.goBack()
    await expect(page).toHaveURL(/\/shop\/laptops\?brand=asus$/)
    await expect(page.getByLabel('Sort by')).toHaveValue('featured')
    await page.goBack()
    await expect(page).toHaveURL(/\/shop\/laptops$/)
    await expect(page.getByRole('complementary', { name: 'Filters' }).getByTestId('brand-asus').getByRole('checkbox')).not.toBeChecked()
    await expectCount(page, 40)
    await page.goBack()
    await expect(page).toHaveURL(/\/shop$/)
    await expectCount(page, 60)
    await page.goForward()
    await expect(page).toHaveURL(/\/shop\/laptops$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Laptops')
  })

  test('deep link with filters renders the same state', async ({ page }) => {
    const qs = 'brand=dell,hp&stock=1&sort=price_desc&f.memory=32GB'
    await open(page, `/shop/laptops?${qs}`)
    await expectCount(page, totalFor(`category=laptops&${qs}`))
    const sidebar = page.getByRole('complementary', { name: 'Filters' })
    await expect(sidebar.getByTestId('brand-dell').getByRole('checkbox')).toBeChecked()
    await expect(sidebar.getByTestId('brand-hp').getByRole('checkbox')).toBeChecked()
    await expect(sidebar.getByRole('switch', { name: /In stock only/ })).toHaveAttribute('aria-checked', 'true')
    await expect(sidebar.getByTestId('filter-spec-memory').getByRole('checkbox', { name: /32GB/ })).toBeChecked()
    await expect(page.getByLabel('Sort by')).toHaveValue('price_desc')
    await expect(page.getByTestId('filter-chip')).toHaveText(['Dell', 'HP', 'In stock', 'Memory: 32GB'])
    const expected = queryProducts(new URLSearchParams(`category=laptops&${qs}`)).items.map((i) => i.slug)
    await expect.poll(() => cards(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-slug')))).toEqual(expected)
  })
})

test('product photos wait until their card comes into view', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 700 })
  await page.goto('/shop')
  const photos = page.getByTestId('product-card').locator('img')
  await expect(photos.first()).toHaveAttribute('src', /^(?!data:)/)
  const waiting = page.getByTestId('product-card').locator('img[src^="data:"]').first()
  await expect(waiting).toBeAttached()
  const card = page.locator(`[data-slug="${await waiting.evaluate((el) => el.closest('[data-slug]')!.getAttribute('data-slug'))}"]`)
  await card.scrollIntoViewIfNeeded()
  await expect(card.locator('img').first()).toHaveAttribute('src', /^(?!data:)/)
})

test.describe('shop — infinite grid', () => {
  test('scrolling loads page 2 and 3 once each, no duplicates, rows are virtualized', async ({ page }) => {
    const store = await open(page, '/shop')
    await expectCount(page, 60)
    const seen = new Set<string>()
    for (let i = 0; i < 40; i++) {
      const slugs = await cards(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-slug')!))
      expect(new Set(slugs).size).toBe(slugs.length) // no duplicates on screen
      slugs.forEach((s) => seen.add(s))
      const endInView = await page.evaluate(() => {
        const end = document.querySelector('[data-testid="end-of-list"]')
        return !!end && end.getBoundingClientRect().top < window.innerHeight
      })
      if (endInView) {
        await page.waitForTimeout(150)
        ;(await cards(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-slug')!))).forEach((s) => seen.add(s))
        break
      }
      await page.mouse.wheel(0, 700)
      await page.waitForTimeout(120)
    }
    await expect(page.getByTestId('end-of-list')).toHaveText(/You’ve seen all 60/)
    const pages = store.callsTo('GET /store/products').map((c) => c.query.get('page'))
    expect(pages.filter((p) => p === '2')).toHaveLength(1)
    expect(pages.filter((p) => p === '3')).toHaveLength(1)
    expect(seen.size).toBe(60)
    // Only rows near the viewport are in the DOM
    expect(await cards(page).count()).toBeLessThan(60)
  })
})
