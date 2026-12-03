import { expect, test, type Locator, type Page } from '@playwright/test'
import { AYESHA, mockApi } from './mock-api'
import { setupCheckout } from './mocks/orders-helpers'
import { mockOrdersApi } from './mocks/orders-api'
import { mockStore } from './mocks/product-routes'
import { mockStoreApi } from './mocks/store-api'

/**
 * Light / dark theme: system default, the shopper's remembered choice, no flash before hydration, broken storage,
 * keyboard access, and readable contrast in light mode on the key pages.
 */

const KEY = 'noctis-theme'
const LIGHT_BG = '#f6f3ee'
const DARK_BG = '#0a0a0b'

const html = (page: Page) => page.locator('html')
const toggle = (page: Page) => page.getByTestId('theme-toggle').first()
const themeColor = (page: Page) => page.locator('meta[name="theme-color"]').first().getAttribute('content')
const bodyBg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const stored = (page: Page) => page.evaluate((k) => localStorage.getItem(k), KEY)

/** Puts a value in localStorage before any page script runs (once per test, so later reloads see the app's own writes). */
async function preset(page: Page, value: string) {
  await page.addInitScript(
    ([k, v]) => {
      if (!sessionStorage.getItem('theme-preset')) {
        localStorage.setItem(k, v)
        sessionStorage.setItem('theme-preset', '1')
      }
    },
    [KEY, value],
  )
}

/** Waits for hydration (the toggle is marked ready once the client has read the theme) and checks its pressed state. */
async function hydrated(page: Page, theme: 'light' | 'dark') {
  await expect(toggle(page)).toHaveAttribute('data-theme-ready', 'true')
  await expect(toggle(page)).toHaveAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false')
}

async function expectTheme(page: Page, theme: 'light' | 'dark') {
  await expect(html(page)).toHaveAttribute('data-theme', theme)
  expect(await themeColor(page)).toBe(theme === 'light' ? LIGHT_BG : DARK_BG)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe(theme)
  expect(await bodyBg(page)).toBe(theme === 'light' ? 'rgb(246, 243, 238)' : 'rgb(10, 10, 11)')
}

/** Console errors React prints for hydration problems (production builds print the minified codes). */
const HYDRATION = /hydrat|did not match|#418|#419|#423|#425/i
function collectErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))
  return errors
}

/* ------------------------------------------------------------------ */
/* Contrast: measured in the page from rendered colours               */
/* ------------------------------------------------------------------ */

interface Measure {
  ratio: number
  large: boolean
  text: string
  fg: string
  bg: string
}

/**
 * WCAG contrast of an element's text against what is actually behind it: every colour is resolved to sRGB by painting
 * it on a canvas (handles oklab / color-mix values), translucent backgrounds are composited up the ancestor chain, and
 * for a gradient fill the worst stop counts.
 */
async function contrast(locator: Locator): Promise<Measure> {
  await locator.scrollIntoViewIfNeeded()
  return locator.evaluate((el) => {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 1
    const ctx = cv.getContext('2d', { willReadFrequently: true })!
    const rgba = (c: string): [number, number, number, number] => {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = '#000'
      ctx.fillStyle = c
      ctx.fillRect(0, 0, 1, 1)
      const d = ctx.getImageData(0, 0, 1, 1).data
      return [d[0], d[1], d[2], d[3] / 255]
    }
    const over = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1)
    const lum = (c: number[]) => {
      const f = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
    }
    const ratio = (a: number[], b: number[]) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
      return (x + 0.05) / (y + 0.05)
    }
    // Colour stops of the top background layer only (lower layers, e.g. a border-box gradient frame, sit behind it)
    const stops = (img: string) => {
      let depth = 0
      let end = img.length
      for (let i = 0; i < img.length; i++) {
        if (img[i] === '(') depth++
        else if (img[i] === ')') depth--
        else if (img[i] === ',' && depth === 0) {
          end = i
          break
        }
      }
      return (img.slice(0, end).match(/(rgba?|oklab|oklch|color)\([^)]*\)/g) ?? []).map(rgba)
    }
    // Background layers from the element up to the page; the first opaque one ends the walk
    const layers: number[][][] = []
    for (let n: Element | null = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n)
      const grad = cs.backgroundImage.includes('gradient') ? stops(cs.backgroundImage).filter((s) => s[3] > 0.5) : []
      if (grad.length) {
        layers.push(grad)
        break
      }
      const bg = rgba(cs.backgroundColor)
      if (bg[3] > 0) layers.push([bg])
      if (bg[3] >= 1) break
    }
    const page = rgba(getComputedStyle(document.body).backgroundColor)
    const candidates = (layers.at(-1)?.length ?? 1) > 1 ? layers.at(-1)! : [layers.at(-1)?.[0] ?? page]
    const cs = getComputedStyle(el)
    const fgRaw = rgba(cs.color)
    let worst = { ratio: Infinity, fg: '', bg: '' }
    for (const base of candidates) {
      let bg = base[3] < 1 ? over(base, page) : base
      for (const l of layers.slice(0, -1).reverse()) bg = over(l[0], bg)
      const fg = over(fgRaw, bg)
      const r = ratio(fg, bg)
      if (r < worst.ratio) worst = { ratio: r, fg: `rgb(${fg.slice(0, 3).map(Math.round)})`, bg: `rgb(${bg.slice(0, 3).map(Math.round)})` }
    }
    const size = parseFloat(cs.fontSize)
    const bold = Number(cs.fontWeight) >= 700
    return { ...worst, large: size >= 24 || (bold && size >= 18.66), text: (el.textContent ?? '').trim().slice(0, 40) }
  })
}

async function expectReadable(locator: Locator, label: string) {
  const m = await contrast(locator)
  const min = m.large ? 3 : 4.5
  expect(m.ratio, `${label} "${m.text}" ${m.fg} on ${m.bg} = ${m.ratio.toFixed(2)}:1 (needs ${min}:1)`).toBeGreaterThanOrEqual(min)
}

/* ------------------------------------------------------------------ */

test.describe('theme — first visit follows the system', () => {
  test.describe('system light', () => {
    test.use({ colorScheme: 'light' })
    test('opens in light, with light browser chrome and no stored choice', async ({ page }) => {
      const errors = collectErrors(page)
      await mockApi(page)
      await mockStore(page)
      await page.goto('/')
      await expectTheme(page, 'light')
      await hydrated(page, 'light')
      expect(await stored(page)).toBeNull()
      expect(errors.filter((e) => HYDRATION.test(e))).toEqual([])
    })
  })

  test.describe('system dark', () => {
    test.use({ colorScheme: 'dark' })
    test('opens in dark', async ({ page }) => {
      await mockApi(page)
      await mockStore(page)
      await page.goto('/')
      await expectTheme(page, 'dark')
      await hydrated(page, 'dark')
      await expect(toggle(page)).toHaveAttribute('aria-label', 'Dark mode')
    })
  })
})

test.describe('theme — the shopper’s choice', () => {
  test.use({ colorScheme: 'dark' })

  test('toggle switches instantly and is remembered across reload and navigation', async ({ page }) => {
    await mockApi(page)
    await mockStoreApi(page)
    await mockStore(page)
    await page.goto('/')
    await hydrated(page, 'dark')

    await toggle(page).click()
    await expectTheme(page, 'light')
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
    expect(await stored(page)).toBe('light')

    await page.reload()
    await expectTheme(page, 'light')

    // client-side navigation keeps it, and so does a fresh load of another page
    await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Shop' }).click()
    await expect(page).toHaveURL(/\/shop$/)
    await expectTheme(page, 'light')
    await page.goto('/account/login')
    await expectTheme(page, 'light')

    // and back to dark
    await page.goto('/shop')
    await toggle(page).click()
    await expectTheme(page, 'dark')
    expect(await stored(page)).toBe('dark')
  })

  test('a stored choice beats the system preference', async ({ page }) => {
    await preset(page, 'light')
    await mockApi(page)
    await mockStore(page)
    await page.goto('/')
    await expectTheme(page, 'light')
    await hydrated(page, 'light')
  })

  test('after choosing, a system change is ignored; without a choice the page follows the system live', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await page.goto('/')
    await hydrated(page, 'dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await expectTheme(page, 'light')
    await page.emulateMedia({ colorScheme: 'dark' })
    await expectTheme(page, 'dark')

    await toggle(page).click() // explicit light
    await expectTheme(page, 'light')
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.waitForTimeout(300)
    await expectTheme(page, 'light')
  })

  test('a choice made in another tab is picked up', async ({ page, context }) => {
    await mockApi(page)
    await mockStore(page)
    await page.goto('/')
    await hydrated(page, 'dark')
    const other = await context.newPage()
    await mockApi(other)
    await mockStoreApi(other)
    await other.goto('/shop')
    await hydrated(other, 'dark')
    await other.getByTestId('theme-toggle').first().click()
    await expectTheme(other, 'light')
    await expectTheme(page, 'light')
    await other.close()
  })

  test('account pages (no toggle there) follow the stored choice', async ({ page }) => {
    await preset(page, 'light')
    await mockApi(page)
    await page.goto('/account/register')
    await expectTheme(page, 'light')
    await expect(page.getByTestId('theme-toggle')).toHaveCount(0)
  })

  test('the gaming section stays a night scene on a light page', async ({ page }) => {
    await preset(page, 'light')
    await mockApi(page)
    await mockStore(page)
    await page.goto('/')
    const gaming = page.locator('#gaming')
    await expect(gaming).toHaveAttribute('data-theme', 'dark')
    expect(await gaming.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(0, 0, 0)')
    // tokens inside resolve to the dark palette
    expect(await gaming.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(245, 243, 240)')
  })
})

test.describe('theme — edge cases', () => {
  test.use({ colorScheme: 'light' })

  test('an unknown stored value falls back to the system', async ({ page }) => {
    await preset(page, 'sepia')
    await mockApi(page)
    await mockStore(page)
    await page.goto('/')
    await expectTheme(page, 'light')
  })

  test('blocked localStorage: the system theme still applies and the toggle still works', async ({ page }) => {
    const errors = collectErrors(page)
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('The operation is insecure.', 'SecurityError')
        },
      })
    })
    await mockApi(page)
    await mockStoreApi(page)
    await page.goto('/shop')
    await expectTheme(page, 'light')
    await hydrated(page, 'light')
    await toggle(page).click()
    await expectTheme(page, 'dark')
    await toggle(page).click()
    await expectTheme(page, 'light')
    expect(errors.filter((e) => /theme|localStorage|SecurityError/i.test(e))).toEqual([])
  })

  test('localStorage that throws on write: the choice still applies for the visit', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = function () {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      }
    })
    await mockApi(page)
    await mockStoreApi(page)
    await page.goto('/shop')
    await hydrated(page, 'light')
    await toggle(page).click()
    await expectTheme(page, 'dark')
  })

  test('no flash: the theme is on <html> before any app JavaScript has run', async ({ page }) => {
    // Hold every app script: the page can paint, but React cannot hydrate
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    await page.route(/\/_next\/static\/.*\.js(\?.*)?$/, async (route) => {
      await gate
      await route.continue()
    })
    await mockApi(page)
    await mockStoreApi(page)
    await page.goto('/shop', { waitUntil: 'domcontentloaded' })
    await expect(html(page)).toHaveAttribute('data-theme', 'light')
    expect(await bodyBg(page)).toBe('rgb(246, 243, 238)')
    expect(await themeColor(page)).toBe(LIGHT_BG)
    // still the server markup (aria-pressed is only corrected after hydration), so this really is pre-hydration
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(toggle(page)).not.toHaveAttribute('data-theme-ready', 'true')
    await expect(page.locator('.theme-icon-moon').first()).toBeVisible()
    await expect(page.locator('.theme-icon-sun').first()).toBeHidden()
    release()
    await hydrated(page, 'light')
    await expect(html(page)).toHaveAttribute('data-theme', 'light')
  })

  test('the initial HTML carries the theme script in <head>, ahead of the page body', async ({ request }) => {
    const res = await request.get('/account/login')
    const body = await res.text()
    const head = body.slice(0, body.indexOf('<body'))
    expect(head).toContain(`localStorage.getItem('${KEY}')`)
    expect(head).toContain("prefers-color-scheme: light")
    expect(head).toMatch(/<meta name="theme-color" content="#0a0a0b"/)
  })

  test('no hydration errors on any key page in light mode', async ({ page }) => {
    const errors = collectErrors(page)
    const api = await mockApi(page)
    await mockStore(page)
    await mockOrdersApi(page, { api })
    for (const path of ['/', '/shop', '/product/noctis-studio-16', '/checkout', '/track', '/no-such-page']) {
      await page.goto(path)
      await hydrated(page, 'light')
      await expect(html(page)).toHaveAttribute('data-theme', 'light')
    }
    // account pages have no toggle: wait for the form to be interactive instead
    await page.goto('/account/login')
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled()
    await page.waitForLoadState('networkidle')
    await expect(html(page)).toHaveAttribute('data-theme', 'light')
    expect(errors.filter((e) => HYDRATION.test(e))).toEqual([])
  })
})

test.describe('theme — keyboard', () => {
  test.use({ colorScheme: 'dark' })

  test('the toggle is reachable with Tab and switches with Enter and Space', async ({ page }) => {
    await mockApi(page)
    await mockStoreApi(page)
    await page.goto('/shop')
    await hydrated(page, 'dark')
    let found = false
    for (let i = 0; i < 40 && !found; i++) {
      await page.keyboard.press('Tab')
      found = await page.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'theme-toggle')
    }
    expect(found, 'theme toggle reached by Tab').toBe(true)
    await expect(toggle(page)).toHaveAccessibleName('Dark mode')
    await page.keyboard.press('Enter')
    await expectTheme(page, 'light')
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
    await page.keyboard.press('Space')
    await expectTheme(page, 'dark')
    await expect(toggle(page)).toBeFocused()
  })

  test.describe('phone', () => {
    test.use({ viewport: { width: 390, height: 844 } })
    test('the mobile menu has the toggle', async ({ page }) => {
      await mockApi(page)
      await mockStoreApi(page)
      await page.goto('/shop')
      await hydrated(page, 'dark')
      await page.getByRole('button', { name: 'Open menu' }).click()
      const menu = page.getByRole('dialog', { name: 'Menu' })
      await menu.getByRole('button', { name: 'Dark mode' }).click()
      await expectTheme(page, 'light')
      await expect(menu.getByRole('button', { name: 'Dark mode' })).toHaveAttribute('aria-pressed', 'false')
    })
  })
})

test.describe('theme — light mode is readable', () => {
  test.use({ colorScheme: 'light' })

  test('colour tokens meet WCAG AA', async ({ page }) => {
    await mockApi(page)
    await page.goto('/account/login')
    await expect(html(page)).toHaveAttribute('data-theme', 'light')
    // [text token, background token, minimum]
    const pairs: [string, string, number][] = [
      ['bone', 'ink', 7],
      ['bone', 'graphite', 7],
      ['mist', 'ink', 4.5],
      ['mist', 'coal', 4.5],
      ['mist', 'graphite', 4.5],
      ['ember-fg', 'ink', 4.5],
      ['ember-fg', 'graphite', 4.5],
      ['ember-soft', 'ink', 4.5],
      ['ice', 'ink', 4.5],
      ['peach', 'ink', 4.5],
      ['plasma', 'ink', 4.5],
      ['danger', 'ink', 4.5],
      ['danger-soft', 'ink', 4.5],
      ['ok', 'ink', 4.5],
      ['ink', 'bone', 4.5], // dark buttons
      ['night', 'ember', 4.5], // text on ember buttons
      ['night', 'ember-hi', 4.5], // …and on their hover
    ]
    const results = await page.evaluate((list) => {
      const cv = document.createElement('canvas')
      const ctx = cv.getContext('2d')!
      const rgb = (c: string) => {
        ctx.clearRect(0, 0, 1, 1)
        ctx.fillStyle = c
        ctx.fillRect(0, 0, 1, 1)
        return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3))
      }
      const lum = (c: number[]) => c.map((v) => v / 255).map((s) => (s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
      const token = (n: string) => {
        const probe = document.createElement('span')
        probe.style.color = `var(--c-${n})`
        document.body.appendChild(probe)
        const c = getComputedStyle(probe).color
        probe.remove()
        return rgb(c)
      }
      return list.map(([fg, bg, min]) => {
        const [a, b] = [lum(token(fg)), lum(token(bg))].sort((x, y) => y - x)
        return { pair: `${fg} on ${bg}`, ratio: (a + 0.05) / (b + 0.05), min }
      })
    }, pairs)
    for (const r of results) expect(r.ratio, `${r.pair}: ${r.ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(r.min)
  })

  test('landing: headline, copy, nav, buttons, cards', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await page.goto('/')
    await hydrated(page, 'light')
    await expectReadable(page.getByTestId('hero-subtitle'), 'hero copy')
    await expectReadable(page.getByTestId('hero-badge'), 'hero badge')
    await expectReadable(page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Shop' }), 'nav link')
    await expectReadable(page.getByTestId('announcement'), 'announcement')
    await expectReadable(page.getByRole('button', { name: 'Explore Collection' }), 'primary button')
    const deal = page.getByTestId('deal-of-week')
    await expectReadable(deal.locator('h3'), 'deal title')
    await expectReadable(deal.locator('p').first(), 'deal eyebrow')
    const card = page.locator('#products article').first()
    await expectReadable(card.locator('h3'), 'featured card title')
    await expectReadable(card.locator('p').first(), 'featured card copy')
  })

  test('shop: heading, filters, cards, buttons, search input', async ({ page }) => {
    await mockApi(page)
    await mockStoreApi(page)
    await page.goto('/shop')
    await expect(page.getByTestId('product-card').first()).toBeVisible()
    await expectReadable(page.getByRole('heading', { level: 1 }), 'h1')
    await expectReadable(page.getByTestId('result-count'), 'result count')
    const card = page.getByTestId('product-card').first()
    await expectReadable(card.locator('h3, h2').first(), 'card name')
    await expectReadable(card.getByRole('button', { name: /Add .* to bag|Sold out|Add to bag/ }).first(), 'card button')
    await expectReadable(page.getByTestId('category-tile-laptops').locator('span span').first(), 'category tile')
    const search = page.getByPlaceholder('Search laptops, brands, specs…')
    await search.fill('xps')
    await expectReadable(search, 'search input text')
  })

  test('product: name, price, savings, stock, add to bag', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    await page.goto('/product/noctis-studio-16')
    await expectReadable(page.getByTestId('product-name'), 'product name')
    await expectReadable(page.getByTestId('product-price'), 'price')
    await expectReadable(page.getByTestId('product-savings'), 'savings')
    await expectReadable(page.getByTestId('stock-line'), 'stock line')
    await expectReadable(page.getByRole('button', { name: /^Add to bag/ }).first(), 'add to bag')
  })

  test('checkout: labels, inputs, hints, totals, place order', async ({ page }) => {
    await setupCheckout(page)
    await page.goto('/checkout')
    await expect(page.getByTestId('summary-line')).toHaveCount(1)
    const form = page.getByRole('form', { name: 'Checkout' })
    await form.getByLabel('Full name').fill('Bilal Ahmed')
    await expectReadable(form.getByLabel('Full name'), 'input text')
    await expectReadable(form.getByText('Full name', { exact: true }), 'label')
    await expectReadable(page.getByText('The rider calls this number before delivery.'), 'hint')
    await expectReadable(page.getByText('Optional').first(), '"Optional" tag')
    await expectReadable(page.getByTestId('summary-total'), 'total')
    await expectReadable(page.getByTestId('place-order'), 'place order')
  })

  test('track and login: headings, inputs, errors', async ({ page }) => {
    const api = await mockApi(page)
    await mockOrdersApi(page, { api })
    await page.goto('/track?number=NX-10038&phone=03001234567')
    await expectReadable(page.getByTestId('tracking-number-heading'), 'order number')
    await expectReadable(page.getByTestId('status-headline'), 'cancelled headline')
    await expectReadable(page.getByTestId('status-badge').first(), 'status badge')

    await page.goto('/account/login')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expectReadable(page.getByText('Enter a valid email'), 'field error')
    await expectReadable(page.getByRole('heading', { level: 1 }).first(), 'login heading')
    await expectReadable(page.getByRole('button', { name: 'Sign in' }), 'sign in button')
  })

  test('signed-in account page', async ({ page }) => {
    const api = await mockApi(page, { customer: AYESHA })
    await mockOrdersApi(page, { api })
    await page.goto('/account')
    await expect(page.getByTestId('order-row')).toHaveCount(5)
    await expectReadable(page.getByTestId('profile-name'), 'profile name')
    await expectReadable(page.getByTestId('order-row-number').first(), 'order row')
    await expectReadable(page.getByTestId('status-badge').first(), 'status badge')
  })
})
