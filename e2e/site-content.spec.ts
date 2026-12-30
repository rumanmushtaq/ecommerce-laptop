import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { CONTENT_DEFAULTS, type SiteContentMap } from '../src/shared/schemas/content'
import { mockApi } from './mock-api'
import { mockStore } from './mocks/product-routes'

/**
 * Admin-edited site content (GET /store/content) on the server-rendered site. The content is fetched by the root
 * layout on the server, so it is set on the mock store server (e2e/mocks/content-api.ts, PUT /__mock/content) and the
 * site's cache is refreshed through its own POST /api/revalidate — the same hook the API calls after an edit.
 * Skipped when API_URL is not the mock store server (e.g. REAL_API runs).
 */
const API_URL = process.env.API_URL ?? 'http://127.0.0.1:4200'
const SECRET = process.env.REVALIDATE_SECRET ?? 'e2e-revalidate-secret'

async function revalidate(request: APIRequestContext) {
  const res = await request.post('/api/revalidate', { headers: { 'x-revalidate-secret': SECRET }, data: { tag: 'store' } })
  expect(res.status()).toBe(200)
}

/** Serve `body` (any JSON, valid or not) from GET /store/content and refresh the site's cached copy. */
async function serveContent(request: APIRequestContext, body: unknown, status = 200) {
  const res = await request.put(`${API_URL}/__mock/content`, { data: { body, status } })
  expect(res.status()).toBe(204)
  await revalidate(request)
}

const withContent = (over: Partial<SiteContentMap>): SiteContentMap => ({ ...CONTENT_DEFAULTS, ...over })

async function openHome(page: Page) {
  await mockApi(page)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto('/')
  return errors
}

const announcement = (page: Page) => page.getByTestId('announcement')
const days = async (page: Page) => Number(((await page.getByTestId('deal-countdown').textContent()) ?? '').match(/^(\d+)days/)?.[1])

test.beforeAll(async ({ request }) => {
  const res = await request.delete(`${API_URL}/__mock/content`).catch(() => null)
  test.skip(res?.status() !== 204, `API_URL (${API_URL}) is not the mock store server`)
})

test.afterEach(async ({ request }) => {
  await request.delete(`${API_URL}/__mock/content`)
  await revalidate(request)
})

test.describe('defaults', () => {
  test('match what the site showed before the editor', async ({ page, request }) => {
    await revalidate(request)
    const errors = await openHome(page)
    await expect(announcement(page)).toContainText('The Night Sale — up to 12% off until Sunday midnight')
    await expect(page.getByTestId('hero-badge')).toHaveText('Studio 16 Graphite Edition — only at Elite IT Traders')
    await expect(page.getByTestId('hero-subtitle')).toHaveText(CONTENT_DEFAULTS.hero.subtitle)
    await expect(page.getByTestId('deal-percent')).toHaveText('−12%')
    await expect(page.locator('#offers')).toContainText('Prices return to normal Sunday at midnight.')
    await expect(page.getByTestId('testimonial-quote')).toContainText('printed Delta-E report')
    await expect(page.locator('#why')).toContainText('Free on orders over Rs 100,000.')
    await expect(page.locator('#products')).toContainText('free express delivery over Rs 100,000 and 30-day returns')
    await expect.poll(() => days(page)).toBeLessThan(7)
    expect(errors).toEqual([])
  })
})

test.describe('announcement', () => {
  test('custom text shows; a path target navigates, a section target scrolls', async ({ page, request }) => {
    await serveContent(request, withContent({ announcement: { enabled: true, messages: [{ text: 'Winter drop: new gaming laptops', target: '/shop/laptops/gaming' }] } }))
    await openHome(page)
    await expect(announcement(page)).toHaveText('Winter drop: new gaming laptops')
    await announcement(page).click()
    await expect(page).toHaveURL(/\/shop\/laptops\/gaming$/)

    await serveContent(request, withContent({ announcement: { enabled: true, messages: [{ text: 'See this week’s reviews', target: 'reviews' }] } }))
    await page.goto('/')
    await expect(announcement(page)).toHaveText('See this week’s reviews')
    await expect(page.locator('#reviews')).not.toBeInViewport()
    await announcement(page).click()
    await expect(page.locator('#reviews')).toBeInViewport()
  })

  test('several messages rotate', async ({ page, request }) => {
    const messages = [
      { text: 'First message', target: 'offers' },
      { text: 'Second message', target: '/shop' },
    ]
    await serveContent(request, withContent({ announcement: { enabled: true, messages } }))
    await openHome(page)
    await expect(announcement(page)).toHaveText('First message')
    // Rotates every 4.2 s once hydrated (the landing page hydrates slowly on a busy machine)
    await expect(announcement(page)).toHaveText('Second message', { timeout: 30_000 })
    await expect(announcement(page)).toHaveAttribute('data-target', '/shop')
  })

  test('disabled: the strip is not shown, on the landing page or elsewhere', async ({ page, request }) => {
    await serveContent(request, withContent({ announcement: { ...CONTENT_DEFAULTS.announcement, enabled: false } }))
    await openHome(page)
    await expect(page.getByTestId('hero-badge')).toBeVisible()
    await expect(announcement(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Dismiss announcement' })).toHaveCount(0)
    await mockStore(page)
    await page.goto('/product/noctis-studio-16')
    await expect(page.getByTestId('product-name')).toBeVisible()
    await expect(announcement(page)).toHaveCount(0)
  })
})

test('hero badge and subtitle', async ({ page, request }) => {
  const subtitle = 'Twelve new machines this month, each one tuned and tested in Lahore before it ships to your door.'
  await serveContent(request, withContent({ hero: { badge: 'Eid edition — free sleeve with every laptop', subtitle } }))
  await openHome(page)
  await expect(page.getByTestId('hero-badge')).toHaveText('Eid edition — free sleeve with every laptop')
  await expect(page.getByTestId('hero-subtitle')).toHaveText(subtitle)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Power,')
})

test.describe('deal of the week', () => {
  test('counts down to endsAt and shows percentOff', async ({ page, request }) => {
    const endsAt = new Date(Date.now() + ((9 * 24 + 5) * 3600 + 30 * 60) * 1000).toISOString()
    await serveContent(request, withContent({ dealOfWeek: { enabled: true, endsAt, percentOff: 25 } }))
    await openHome(page)
    await page.getByTestId('deal-of-week').scrollIntoViewIfNeeded()
    await expect(page.getByTestId('deal-percent')).toHaveText('−25%')
    // 9 days 5 h 30 min away: the coming-Sunday fallback could never show 09 days
    await expect(page.getByTestId('deal-countdown')).toHaveText(/^09days05hrs(29|30)min/)
    const offers = page.locator('#offers')
    await expect(offers).not.toContainText('Sunday at midnight')
    await expect(offers).toContainText(/Prices return to normal \w+day \d{1,2} \w+, \d{1,2}:\d\d (am|pm)\. No codes/)
  })

  test('an endsAt in the past shows zeros', async ({ page, request }) => {
    await serveContent(request, withContent({ dealOfWeek: { enabled: true, endsAt: '2026-01-01T00:00:00+05:00', percentOff: 12 } }))
    await openHome(page)
    await page.getByTestId('deal-of-week').scrollIntoViewIfNeeded()
    await expect(page.getByTestId('deal-countdown')).toHaveText('00days00hrs00min00sec')
  })

  test('disabled: no deal card, the other offers stay', async ({ page, request }) => {
    await serveContent(request, withContent({ dealOfWeek: { enabled: false, endsAt: null, percentOff: 12 } }))
    await openHome(page)
    const offers = page.locator('#offers')
    await offers.scrollIntoViewIfNeeded()
    await expect(offers.getByText('Creator bundle')).toBeVisible()
    await expect(offers.getByText('Trade-in estimator')).toBeVisible()
    await expect(page.getByTestId('deal-of-week')).toHaveCount(0)
    await expect(page.getByTestId('deal-countdown')).toHaveCount(0)
    await expect(offers).not.toContainText('Prices return to normal')
    await expect(offers).toContainText('No codes, no catches')
  })
})

test('testimonials come from the content list', async ({ page, request }) => {
  const items = [
    { name: 'Zara Malik', role: 'Animator, Karachi', product: 'Noctis Studio 16', rating: 5, quote: 'Rendered my whole short film on it without a single thermal throttle.' },
    { name: 'Bilal Ahmed', role: 'Student, Lahore', product: 'Surface Laptop 7', rating: 4, quote: 'Cash on delivery made it easy, and it arrived the next afternoon.' },
  ]
  await serveContent(request, withContent({ testimonials: { items } }))
  await openHome(page)
  const reviews = page.locator('#reviews')
  await reviews.scrollIntoViewIfNeeded()
  await expect(page.getByTestId('testimonial-quote')).toHaveText(`“${items[0].quote}”`)
  await expect(reviews).toContainText('Animator, Karachi')
  await expect(reviews.getByRole('button', { name: /^Show review \d+$/ })).toHaveCount(2)
  await reviews.getByRole('button', { name: 'Next review' }).click()
  await expect(page.getByTestId('testimonial-quote')).toHaveText(`“${items[1].quote}”`)
  await expect(reviews).toContainText('Bought Surface Laptop 7')
  await reviews.getByRole('button', { name: 'Next review' }).click()
  await expect(page.getByTestId('testimonial-quote')).toHaveText(`“${items[0].quote}”`)
  await expect(reviews).not.toContainText('Amara Okafor')
})

test.describe('delivery fees', () => {
  const drawer = (page: Page) => page.getByRole('dialog', { name: 'Shopping bag' })
  const bagButton = (page: Page) => page.getByRole('button', { name: /^Bag, \d+ items$/ }).first()

  test('a new free-over amount shows on the landing page, product page and bag', async ({ page, request }) => {
    await serveContent(request, withContent({ shipping: { flatFee: 300_00, freeOver: 150_000_00 } }))
    await openHome(page)
    await expect(page.locator('#why')).toContainText('Free on orders over Rs 150,000.')
    await expect(page.locator('#products')).toContainText('free express delivery over Rs 150,000 and 30-day returns')

    await mockStore(page)
    await page.goto('/product/mx-master-4')
    await expect(page.getByTestId('delivery-notes')).toContainText('Free express delivery on orders over Rs 150,000 · insured')
    await page.getByTestId('add-to-bag').click()
    await bagButton(page).click()
    await expect(drawer(page).getByTestId('free-shipping')).toContainText('Add Rs 125,000 more for free express delivery')
  })

  test('freeOver 0 = never free: no "free over" wording anywhere', async ({ page, request }) => {
    await serveContent(request, withContent({ shipping: { flatFee: 500_00, freeOver: 0 } }))
    await openHome(page)
    await expect(page.locator('#why')).toContainText('Tracked and signature-on-delivery. Rs 500 flat, anywhere we deliver.')
    await expect(page.locator('#products')).toContainText('Every price includes our 2-year warranty and 30-day returns.')
    await expect(page.locator('#why')).not.toContainText('Free on orders')

    await mockStore(page)
    await page.goto('/product/mx-master-4')
    await expect(page.getByTestId('delivery-notes')).toContainText('Express delivery for Rs 500 · insured')
    await expect(page.getByTestId('delivery-notes')).not.toContainText('Free express')
    await page.getByTestId('add-to-bag').click()
    await bagButton(page).click()
    await expect(drawer(page).getByTestId('bag-line')).toHaveCount(1)
    await expect(drawer(page).getByTestId('free-shipping')).toHaveCount(0)
  })
})

test.describe('broken content falls back to defaults', () => {
  test('each broken block falls back on its own; valid blocks still apply', async ({ page, request }) => {
    await serveContent(request, {
      announcement: { enabled: 'yes', messages: [] },
      hero: { badge: 'Still applied — this block is valid', subtitle: 'A valid subtitle survives its broken neighbours on the page.' },
      dealOfWeek: { enabled: true, endsAt: 'next friday', percentOff: 500 },
      testimonials: { items: [] },
      shipping: { flatFee: -5, freeOver: 'lots' },
      somethingElse: { ignored: true },
    })
    const errors = await openHome(page)
    await expect(page.getByTestId('hero-badge')).toHaveText('Still applied — this block is valid')
    await expect(announcement(page)).toContainText('The Night Sale — up to 12% off until Sunday midnight')
    await expect(page.getByTestId('deal-percent')).toHaveText('−12%')
    await expect(page.getByTestId('testimonial-quote')).toContainText('printed Delta-E report')
    await expect(page.locator('#why')).toContainText('Free on orders over Rs 100,000.')
    expect(errors).toEqual([])
  })

  test('a failing or garbage endpoint: the whole site uses the defaults', async ({ page, request }) => {
    await serveContent(request, { statusCode: 500, code: 'INTERNAL', message: 'boom' }, 500)
    const errors = await openHome(page)
    await expect(page.getByTestId('hero-badge')).toHaveText('Studio 16 Graphite Edition — only at Elite IT Traders')
    await expect(announcement(page)).toContainText('The Night Sale')

    await serveContent(request, ['not', 'an', 'object'])
    await page.goto('/')
    await expect(page.getByTestId('hero-subtitle')).toHaveText(CONTENT_DEFAULTS.hero.subtitle)
    await expect(page.getByTestId('deal-percent')).toHaveText('−12%')
    expect(errors).toEqual([])
  })
})

test.describe('POST /api/revalidate', () => {
  test('401 without the right secret; 200 with it (answered here, not proxied to the API)', async ({ request }) => {
    const none = await request.post('/api/revalidate', { data: { tag: 'store' } })
    expect(none.status()).toBe(401)
    const wrong = await request.post('/api/revalidate', { headers: { 'x-revalidate-secret': 'nope' }, data: { tag: 'store' } })
    expect(wrong.status()).toBe(401)
    expect((await wrong.json()).code).toBe('UNAUTHORIZED')
    const ok = await request.post('/api/revalidate', { headers: { 'x-revalidate-secret': SECRET } })
    expect(ok.status()).toBe(200)
    expect(await ok.json()).toMatchObject({ revalidated: true, tag: 'store' })
  })

  test('without a refresh, a content change waits for the cache', async ({ page, request }) => {
    await revalidate(request)
    await openHome(page)
    await expect(page.getByTestId('hero-badge')).toHaveText(CONTENT_DEFAULTS.hero.badge)
    await request.put(`${API_URL}/__mock/content`, { data: { body: withContent({ hero: { ...CONTENT_DEFAULTS.hero, badge: 'Not yet visible' } }) } })
    await page.goto('/')
    await expect(page.getByTestId('hero-badge')).toHaveText(CONTENT_DEFAULTS.hero.badge)
    await revalidate(request)
    await page.goto('/')
    await expect(page.getByTestId('hero-badge')).toHaveText('Not yet visible')
  })
})

test.describe('slider', () => {
  const [laptops, audio, desk] = CONTENT_DEFAULTS.slider.slides
  const active = (page: Page) => page.locator('[data-testid="slide"][data-active="true"]')
  const slider = (over: Partial<SiteContentMap['slider']>) => withContent({ slider: { ...CONTENT_DEFAULTS.slider, ...over } })

  /** The slider sits below the products, so it is scrolled to first */
  const openSlider = async (page: Page) => {
    const errors = await openHome(page)
    // The products above it can still change height while the page starts up, so scroll until it stays in view
    await expect(async () => {
      await page.getByTestId('slider').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await page.waitForTimeout(250)
      await expect(page.getByTestId('slider')).toBeInViewport({ ratio: 0.5, timeout: 500 })
    }).toPass({ timeout: 15_000 })
    return errors
  }

  test('sits right after the products: arrows, bars and the keyboard change slides; pictures wait until it is near', async ({ page, request }) => {
    await serveContent(request, slider({ seconds: 20 }))
    const pictures = new Set<string>()
    page.on('request', (r) => r.url().includes('/slides/') && pictures.add(new URL(r.url()).pathname))
    const errors = await openHome(page)
    await expect(page.locator('#top h1')).toBeInViewport()
    expect(await page.locator('#products').evaluate((el) => el.nextElementSibling?.getAttribute('data-testid'))).toBe('slider')
    await page.waitForLoadState('load')
    expect([...pictures]).toEqual([])
    const box = page.getByTestId('slider')
    await box.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect(box).toBeInViewport({ ratio: 0.5 })
    await expect(active(page).getByRole('heading', { level: 2 })).toHaveText(`${laptops.title}${laptops.accent}`)
    await box.getByRole('button', { name: 'Next slide' }).click()
    await expect(active(page)).toContainText(audio.accent)
    await expect(active(page).getByRole('link')).toHaveCount(1)
    await box.getByRole('button', { name: 'Show slide 3' }).click()
    await expect(active(page)).toContainText(desk.accent)
    await page.keyboard.press('ArrowRight') // past the last one comes the first
    await expect(active(page)).toContainText(laptops.accent)
    await box.getByRole('button', { name: 'Previous slide' }).click()
    await expect(active(page)).toContainText(desk.accent)
    expect([...pictures].sort()).toEqual(['/slides/audio.webp', '/slides/desk.webp', '/slides/laptops.webp'])
    await expect(page.getByRole('link', { name: 'Elite IT Traders home' })).toHaveAttribute('href', '#top')
    await active(page).getByRole('link', { name: desk.button }).click()
    await expect(page).toHaveURL(/\/shop\/computer-gaming-gear$/)
    expect(errors).toEqual([])
  })

  test('moves on by itself after the set time, and stops with Pause', async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 }) // no 3D there: it starves timers on a machine without a GPU
    await serveContent(request, slider({ seconds: 3 }))
    await openSlider(page)
    await expect(active(page)).toContainText(audio.accent, { timeout: 6_000 })
    await page.getByRole('button', { name: 'Pause slides' }).click()
    const kept = (await active(page).getAttribute('aria-label'))!
    await page.waitForTimeout(4_000)
    await expect(active(page)).toHaveAttribute('aria-label', kept)
    await page.getByRole('button', { name: 'Play slides' }).click()
    await expect(active(page)).not.toHaveAttribute('aria-label', kept, { timeout: 8_000 })
  })

  test('stays put with reduced motion', async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await serveContent(request, slider({ seconds: 3 }))
    await openSlider(page)
    await page.waitForTimeout(3_600)
    await expect(active(page)).toContainText(laptops.accent)
  })

  test('hidden slides are left out; a picture without a button is the link; one slide has no controls', async ({ page, request }) => {
    const banner = { ...audio, label: '', title: '', accent: '', text: '', button: '', target: '/shop/audio' }
    await serveContent(request, slider({ slides: [{ ...laptops, visible: false }, banner] }))
    await openSlider(page)
    await expect(page.getByTestId('slide')).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Next slide' })).toHaveCount(0)
    await active(page).getByRole('link', { name: 'Highlight 1' }).click()
    await expect(page).toHaveURL(/\/shop\/audio$/)
  })

  test('switched off, it leaves the page', async ({ page, request }) => {
    await serveContent(request, slider({ enabled: false }))
    await openHome(page)
    await expect(page.getByTestId('slider')).toHaveCount(0)
    await expect(page.locator('#top h1')).toBeInViewport()
  })

  test('phones get the tall picture and can swipe', async ({ browser, request }) => {
    await serveContent(request, slider({ seconds: 20 }))
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    const page = await context.newPage()
    await openSlider(page)
    await expect.poll(() => active(page).locator('img').evaluate((i: HTMLImageElement) => new URL(i.currentSrc).pathname)).toBe('/slides/laptops-phone.webp')
    const swipe = (from: number, to: number) =>
      page.getByTestId('slider').evaluate(
        (el, [a, b]) => {
          const target = el.firstElementChild!
          const at = (x: number) => new Touch({ identifier: 1, target, clientX: x, clientY: 400 })
          target.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [at(a)], changedTouches: [at(a)] }))
          target.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [at(b)] }))
        },
        [from, to] as const,
      )
    await swipe(300, 120)
    await expect(active(page)).toContainText(audio.accent)
    await swipe(120, 300)
    await expect(active(page)).toContainText(laptops.accent)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    await context.close()
  })
})
