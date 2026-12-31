import { expect, test, type Locator, type Page } from '@playwright/test'
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { AYESHA, mockApi, setMockCustomer } from './mock-api'
import { setupCheckout } from './mocks/orders-helpers'
import { mockOrdersApi } from './mocks/orders-api'
import { mockStore } from './mocks/product-routes'
import { mockStoreApi } from './mocks/store-api'
import { audit, box, companionBox, type AuditReport } from './responsive-audit'

/**
 * Responsive audit: every page and overlay at phone, tablet and desktop widths, in light and dark.
 * Each screen state is checked for horizontal scroll, content cut off at the edges, clipped or overlapping text,
 * small tap targets (touch widths), tiny body text (phones), and dialogs that don't fit or can't scroll.
 *
 *   RESP_SHOTS=/path   also save a screenshot of every state (light + dark)
 *   RESP_ONLY=landing|shop   page filter      RESP_WIDTHS=320,768   width filter      RESP_THEMES=light
 *   RESP_SOFT=1        log problems to RESP_SHOTS/report.jsonl instead of failing (for a first survey)
 */
const SHOTS = process.env.RESP_SHOTS
const SOFT = !!process.env.RESP_SOFT
const ONLY = process.env.RESP_ONLY
const WIDTHS = process.env.RESP_WIDTHS?.split(',')
const THEMES = (process.env.RESP_THEMES?.split(',') ?? ['light', 'dark']) as ('light' | 'dark')[]

type Kind = 'phone' | 'tablet' | 'desktop'
const VIEWPORTS: { name: string; width: number; height: number; kind: Kind }[] = [
  { name: '320', width: 320, height: 640, kind: 'phone' },
  { name: '360', width: 360, height: 780, kind: 'phone' },
  { name: '375', width: 375, height: 667, kind: 'phone' },
  { name: '414', width: 414, height: 896, kind: 'phone' },
  { name: '768x1024', width: 768, height: 1024, kind: 'tablet' },
  { name: '1024x768', width: 1024, height: 768, kind: 'tablet' },
  { name: '1024x1366', width: 1024, height: 1366, kind: 'tablet' },
  { name: '1280', width: 1280, height: 800, kind: 'desktop' },
  { name: '1440', width: 1440, height: 900, kind: 'desktop' },
  { name: '1440x770', width: 1440, height: 770, kind: 'desktop' },
]

const want = (key: string) => !ONLY || new RegExp(ONLY).test(key)

async function settle(page: Page, ms = 700) {
  await page.waitForLoadState('networkidle').catch(() => undefined)
  await page.waitForTimeout(ms)
}

async function scrollTo(page: Page, y: number | 'bottom', ms = 1200) {
  await page.evaluate((top) => {
    window.scrollTo({ top: top === 'bottom' ? document.documentElement.scrollHeight : top, behavior: 'instant' as ScrollBehavior })
  }, y)
  await page.waitForTimeout(ms)
}

/** Scrolls a landing section to just under the navbar and lets its reveal animations finish. */
async function section(page: Page, id: string, ms = 1500) {
  await page.evaluate((sid) => {
    const el = document.getElementById(sid)
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: 'instant' as ScrollBehavior })
  }, id)
  await page.waitForTimeout(ms)
}

/** One test's findings; every state adds to it and the test fails at the end with the full list. */
class Findings {
  list: string[] = []
  constructor(
    private page: Page,
    private vp: (typeof VIEWPORTS)[number],
    private theme: string,
    private group: string,
  ) {}

  async check(state: string, opts: { scope?: string; covered?: boolean; skip?: (keyof AuditReport)[] } = {}) {
    const r = await audit(this.page, { touch: this.vp.kind !== 'desktop', phone: this.vp.kind === 'phone', scope: opts.scope, covered: opts.covered })
    const skip = new Set(opts.skip ?? [])
    const add = (kind: string, items: string[]) => items.forEach((i) => this.list.push(`[${state}] ${kind}: ${i}`))
    if (r.overflowX > 0 && !skip.has('overflowX')) this.list.push(`[${state}] horizontal scroll: ${r.overflowX}px`)
    for (const k of ['offscreen', 'clipped', 'overlaps', 'targets', 'tinyText', 'covered'] as const) if (!skip.has(k)) add(k, r[k])
    if (SHOTS) await this.shot(state)
  }

  async shot(state: string) {
    if (!SHOTS) return
    mkdirSync(SHOTS, { recursive: true })
    await this.page.screenshot({ path: join(SHOTS, `${this.group}--${state}--${this.vp.name}-${this.theme}.png`) })
  }

  /** Records a failed expectation without stopping the test. */
  fail(state: string, msg: string) {
    this.list.push(`[${state}] ${msg}`)
  }

  /** The element is rendered, inside the viewport horizontally, and (with `fully`) vertically too. */
  async inView(state: string, loc: Locator, name: string, fully = false) {
    const b = await loc.boundingBox()
    const { width, height } = this.vp
    if (!b) return this.fail(state, `${name} not rendered`)
    if (b.x < -1 || b.x + b.width > width + 1) this.fail(state, `${name} sticks out sideways (${Math.round(b.x)}…${Math.round(b.x + b.width)} of ${width})`)
    if (fully && (b.y < -1 || b.y + b.height > height + 1)) this.fail(state, `${name} not fully on screen (${Math.round(b.y)}…${Math.round(b.y + b.height)} of ${height})`)
  }

  /** A dialog either fits in the viewport or has a scrolling area for its content. */
  async dialogFits(state: string, selector: string) {
    const res = await this.page.evaluate(
      ({ sel, vh, vw }) => {
        const el = document.querySelector(sel)
        if (!el) return 'missing'
        const r = el.getBoundingClientRect()
        if (r.left < -1 || r.right > vw + 1) return `wider than the screen (${Math.round(r.left)}…${Math.round(r.right)})`
        if (r.top >= -1 && r.bottom <= vh + 1) return ''
        const scroller = [el, ...Array.from(el.querySelectorAll('*'))].find((n) => {
          const cs = getComputedStyle(n)
          return /(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight
        })
        if (!scroller) return `taller than the screen (${Math.round(r.top)}…${Math.round(r.bottom)} of ${vh}) with nothing to scroll`
        const sr = scroller.getBoundingClientRect()
        return sr.top >= -1 && sr.bottom <= vh + 1 ? '' : `scroll area itself runs off screen (${Math.round(sr.top)}…${Math.round(sr.bottom)})`
      },
      { sel: selector, vh: this.vp.height, vw: this.vp.width },
    )
    if (res) this.fail(state, `dialog ${selector}: ${res}`)
  }

  done() {
    if (SOFT) {
      if (SHOTS && this.list.length) {
        mkdirSync(SHOTS, { recursive: true })
        appendFileSync(join(SHOTS, 'report.jsonl'), JSON.stringify({ group: this.group, vp: this.vp.name, theme: this.theme, problems: this.list }) + '\n')
      }
      return
    }
    expect(this.list, `responsive problems:\n${this.list.join('\n')}`).toEqual([])
  }
}

/** The fixed navbar must not sit on top of the page's first heading when the page opens. */
async function headerClear(page: Page, f: Findings, state: string, heading: Locator) {
  const header = await box(page, 'header.fixed, header[class*="fixed"]')
  const h = await heading.boundingBox()
  if (header && h && h.y < header.bottom - 4) f.fail(state, `navbar (bottom ${Math.round(header.bottom)}) covers the heading (top ${Math.round(h.y)})`)
}

for (const theme of THEMES) {
  for (const vp of VIEWPORTS.filter((v) => !WIDTHS || WIDTHS.includes(v.name) || WIDTHS.includes(String(v.width)))) {
    test.describe(`responsive ${vp.name} ${theme}`, () => {
      const touch = vp.kind !== 'desktop'
      test.use({
        colorScheme: theme,
        viewport: { width: vp.width, height: vp.height },
        hasTouch: touch,
        isMobile: vp.kind === 'phone',
        reducedMotion: 'no-preference',
      })
      const phone = vp.kind === 'phone'
      const narrow = vp.width < 1024 // below lg: mobile menu, filter drawer, sticky bars

      test('landing', async ({ page }) => {
        test.skip(!want('landing'))
        test.setTimeout(300_000)
        const f = new Findings(page, vp, theme, 'landing')
        await mockApi(page)
        await mockStore(page)
        await page.goto('/')
        await settle(page, 2500)
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)

        // hero
        const h1 = page.locator('#top h1')
        await f.inView('hero', h1, 'hero headline')
        await headerClear(page, f, 'hero', h1)
        await f.inView('hero', page.getByRole('button', { name: 'Explore Collection' }), 'hero CTA', true)
        await f.inView('hero', page.getByTestId('announcement'), 'announcement strip')
        if (!narrow) {
          const card = page.getByRole('tablist', { name: 'Laptop designs' }).locator('xpath=ancestor::div[contains(@class,"glass")][1]')
          await f.inView('hero', card, '"Now showing" card', true)
          const cb = await card.boundingBox()
          const ctas = await page.getByRole('button', { name: 'Discover Best Deals' }).boundingBox()
          const sub = await page.getByTestId('hero-subtitle').boundingBox()
          for (const [n, b] of [['CTA', ctas], ['subtitle', sub]] as const)
            if (cb && b && b.x + b.width > cb.x && b.y + b.height > cb.y && b.y < cb.y + cb.height) f.fail('hero', `"Now showing" card overlaps the hero ${n}`)
        }
        await f.check('hero')

        for (const id of ['collections', 'products', 'showcase', 'gaming', 'offers', 'why', 'reviews', 'newsletter', 'google-reviews']) {
          await section(page, id)
          await f.check(id)
        }
        // slider, right after the products
        await page.getByTestId('slider').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await page.waitForTimeout(1200)
        const slide = page.locator('[data-testid="slide"][data-active="true"]')
        await f.inView('slider', slide.getByRole('heading'), 'slide headline', true)
        await headerClear(page, f, 'slider', slide.getByRole('heading'))
        await f.inView('slider', slide.getByRole('link').first(), 'slide button', true)
        await f.check('slider')
        // the showcase is a long pinned scroll: check its later chapters too
        for (const p of [0.35, 0.7]) {
          await page.evaluate((k) => {
            const el = document.getElementById('showcase')
            if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + el.offsetHeight * k, behavior: 'instant' as ScrollBehavior })
          }, p)
          await page.waitForTimeout(1200)
          await f.check(`showcase-${Math.round(p * 100)}`)
        }
        await scrollTo(page, 'bottom', 1600)
        await f.check('footer', { covered: true })

        // mobile shop bar (phones/tablets) sits over content but must keep clear of the screen edges
        if (narrow) {
          await section(page, 'products', 900)
          const bar = page.locator('div.fixed.bottom-3').filter({ has: page.getByRole('link', { name: 'Shop laptops' }) })
          if (await bar.count()) await f.inView('products', bar, 'mobile shop bar', true)
        }
        f.done()
      })

      test('deal-of-the-week laptop docks into its card', async ({ page }) => {
        test.skip(!want('dock') || vp.kind === 'phone')
        test.setTimeout(180_000)
        const f = new Findings(page, vp, theme, 'dock')
        await mockApi(page)
        await mockStore(page)
        await page.goto('/')
        await settle(page, 1500)
        // the live 3D boots on idle; wait for it, or report that this browser can't run it
        const live = await page
          .waitForFunction(() => !!document.querySelector('div.fixed.inset-0 canvas') && !document.querySelector('div.fixed.inset-0 canvas')!.closest('[role="dialog"]'), null, { timeout: 25_000 })
          .then(() => true)
          .catch(() => false)
        test.skip(!live, 'live 3D did not start in this browser')
        await page.waitForTimeout(1500)

        const slotSel = '[data-companion="offers"]'
        const center = async (dy = 0) => {
          await page.evaluate(
            ({ sel, d }) => {
              const r = document.querySelector(sel)!.getBoundingClientRect()
              window.scrollTo({ top: window.scrollY + r.top + r.height / 2 - window.innerHeight / 2 + d, behavior: 'instant' as ScrollBehavior })
            },
            { sel: slotSel, d: dy },
          )
          await page.waitForTimeout(2600)
        }
        // arrive from above (the trip from the gaming section), then nudge the page while the card stays on screen
        await section(page, 'gaming', 1500)
        const offsets = [0, -0.12, 0.12, 0]
        const centers: { x: number; y: number }[] = []
        for (const k of offsets) {
          await center(k * vp.height)
          const slot = (await box(page, slotSel))!
          const lap = await companionBox(page)
          await f.shot(`offset${Math.round(k * 100)}`)
          if (!lap || lap.empty) {
            f.fail(`offset ${k}`, 'no laptop pixels on screen')
            continue
          }
          const cx = lap.left + lap.width / 2
          const cy = lap.top + lap.height / 2
          const sx = slot.left + slot.width / 2
          const sy = slot.top + slot.height / 2
          centers.push({ x: cx - sx, y: cy - sy })
          const tag = `offset ${k}: laptop ${Math.round(lap.left)},${Math.round(lap.top)} ${Math.round(lap.width)}×${Math.round(lap.height)}; slot ${Math.round(slot.left)},${Math.round(slot.top)} ${Math.round(slot.width)}×${Math.round(slot.height)}`
          if (Math.abs(cx - sx) > slot.width * 0.15 || Math.abs(cy - sy) > slot.height * 0.2) f.fail('dock', `laptop not centred in the deal card (${tag})`)
          if (lap.width > slot.width * 1.15 || lap.width < slot.width * 0.45) f.fail('dock', `laptop size off for the card (${tag})`)
          const card = (await box(page, '[data-testid="deal-of-week"]'))!
          if (lap.left < card.left - 8 || lap.right > card.right + 8) f.fail('dock', `laptop spills out of the deal card (${tag}; card ${Math.round(card.left)}…${Math.round(card.right)})`)
        }
        // it must sit still in the card while the card is on screen (follows the card, no drift)
        // (the docked laptop idles: a slow sway and bob move its outline by a few percent, so allow for that)
        const slot = (await box(page, slotSel))!
        const tx = Math.max(16, slot.width * 0.05)
        const ty = Math.max(20, slot.height * 0.07)
        for (const c of centers.slice(1))
          if (Math.abs(c.x - centers[0].x) > tx || Math.abs(c.y - centers[0].y) > ty) f.fail('dock', `laptop drifts inside the card while scrolling (${JSON.stringify(centers.map((p) => [Math.round(p.x), Math.round(p.y)]))})`)
        f.done()
      })

      test('navigation: mobile menu, mega menu, search', async ({ page }) => {
        test.skip(!want('nav'))
        const f = new Findings(page, vp, theme, 'nav')
        await mockApi(page)
        await mockStoreApi(page)
        await mockStore(page)
        await page.goto('/shop')
        await expect(page.getByTestId('product-card').first()).toBeVisible()
        await settle(page)
        const header = page.locator('header').first()
        await f.inView('top', header, 'navbar', true)
        // (phones reach the wishlist from the menu and the bag drawer; the heart joins the navbar from 640px)
        for (const name of vp.width >= 640 ? [/^Bag, \d+ items$/, /^Wishlist/] : [/^Bag, \d+ items$/])
          await f.inView('top', header.getByRole('button', { name }).first(), `navbar ${name}`, true)
        if (narrow) {
          await page.getByRole('button', { name: 'Open menu' }).click()
          const menu = page.getByRole('dialog', { name: 'Menu' })
          await expect(menu).toBeVisible()
          await page.waitForTimeout(1000)
          await f.dialogFits('mobile-menu', '[role="dialog"][aria-label="Menu"]')
          await f.check('mobile-menu', { scope: '[role="dialog"][aria-label="Menu"]' })
          await f.inView('mobile-menu', menu.getByRole('button', { name: /^Wishlist/ }), 'menu wishlist entry')
          await menu.evaluate((el) => el.scrollTo(0, el.scrollHeight))
          await page.waitForTimeout(400)
          await f.inView('mobile-menu', menu.getByRole('link', { name: /Sign in|My account/ }), 'menu account link', true)
          await f.shot('mobile-menu-bottom')
          await page.getByRole('button', { name: 'Close menu' }).click()
          await expect(menu).toBeHidden()
        } else {
          await page.getByRole('button', { name: 'Categories' }).hover()
          await page.waitForTimeout(1000)
          const mega = page.locator('header .grid-cols-4').first()
          await expect(mega).toBeVisible()
          await f.inView('mega-menu', mega, 'mega menu', true)
          await f.check('mega-menu', { scope: 'header' })
          await page.mouse.move(vp.width / 2, vp.height - 10)
          await page.waitForTimeout(600)
        }
        // search overlay with results
        await (phone ? header.getByRole('button', { name: 'Search' }) : page.getByRole('button', { name: /Search laptops/ }).first()).click()
        const dlg = page.getByRole('dialog', { name: 'Search the store' })
        await expect(dlg).toBeVisible()
        await page.keyboard.type('stu')
        await settle(page, 900)
        await f.dialogFits('search', '[role="dialog"][aria-label="Search the store"]')
        await f.check('search', { scope: '[role="dialog"][aria-label="Search the store"]' })
        f.done()
      })

      test('shop: grid, filters, sort, more pages', async ({ page }) => {
        test.skip(!want('shop'))
        const f = new Findings(page, vp, theme, 'shop')
        await mockApi(page)
        await mockStoreApi(page)
        await page.goto('/shop/laptops')
        await expect(page.getByTestId('product-card').first()).toBeVisible()
        await settle(page)
        await headerClear(page, f, 'top', page.getByRole('heading', { level: 1 }))
        await f.inView('top', page.getByRole('combobox').first(), 'sort select')
        await f.check('top')
        // grid columns: phones 2 (1 on the narrowest), tablets 2–3, desktop 3–4
        const xs = await page.getByTestId('product-card').evaluateAll((els) => [...new Set(els.slice(0, 8).map((e) => Math.round(e.getBoundingClientRect().left)))].length)
        const cols = { phone: [1, 2], tablet: [2, 3], desktop: [3, 4] }[vp.kind]
        if (!cols.includes(xs)) f.fail('grid', `${xs} product columns (expected ${cols.join(' or ')})`)
        const card = await page.getByTestId('product-card').first().boundingBox()
        if (card && card.width < 140) f.fail('grid', `product cards only ${Math.round(card.width)}px wide`)
        await scrollTo(page, 700)
        await f.check('grid')
        // filters: drawer below lg, sidebar from lg
        if (narrow) {
          await expect(page.getByRole('complementary', { name: 'Filters' })).toBeHidden()
          await page.getByTestId('open-filters').click()
          const drawer = page.getByRole('dialog').filter({ has: page.locator('#filter-drawer-title') })
          await expect(drawer).toBeVisible()
          await page.waitForTimeout(800)
          await f.dialogFits('filter-drawer', '[role="dialog"][aria-labelledby="filter-drawer-title"]')
          await f.check('filter-drawer', { scope: '[role="dialog"][aria-labelledby="filter-drawer-title"]' })
          await page.getByRole('button', { name: 'Close filters' }).click()
          await expect(drawer).toBeHidden()
        } else {
          await expect(page.getByRole('complementary', { name: 'Filters' })).toBeVisible()
          await expect(page.getByTestId('open-filters')).toBeHidden()
        }
        // bottom of the list (infinite scroll / end of list) and the footer
        for (let i = 0; i < 6; i++) {
          await scrollTo(page, 'bottom', 900)
          if (await page.getByTestId('end-of-list').isVisible().catch(() => false)) break
        }
        await scrollTo(page, 'bottom', 1000)
        await f.check('bottom', { covered: true })
        f.done()
      })

      test('product page: gallery, 3D, variants, sticky bar', async ({ page }) => {
        test.skip(!want('product'))
        test.setTimeout(150_000)
        const f = new Findings(page, vp, theme, 'product')
        await mockApi(page)
        await mockStore(page)
        await page.goto('/product/noctis-studio-16')
        await expect(page.getByTestId('product-name')).toBeVisible()
        await settle(page, 1200)
        await headerClear(page, f, 'top', page.getByTestId('breadcrumb').or(page.getByRole('navigation', { name: 'Breadcrumb' })).first())
        await f.inView('top', page.getByTestId('gallery'), 'gallery')
        await f.check('top')
        if (narrow) {
          const bar = page.getByTestId('sticky-bar')
          await expect(bar).toBeVisible()
          await f.inView('top', bar, 'sticky add-to-bag bar', true)
          await f.inView('top', page.getByTestId('sticky-add'), 'sticky add button', true)
        }
        // buy box
        await page.getByTestId('product-name').scrollIntoViewIfNeeded()
        await page.evaluate(() => window.scrollBy({ top: -80, behavior: 'instant' as ScrollBehavior }))
        await page.waitForTimeout(600)
        await f.inView('buy', page.getByTestId('add-to-bag'), 'add to bag')
        await f.inView('buy', page.getByTestId('buy-now'), 'buy now')
        await f.check('buy')
        await page.getByTestId('add-to-bag').scrollIntoViewIfNeeded()
        await page.waitForTimeout(500)
        await f.check('buy-actions')
        // specs + related
        await page.getByTestId('specs').scrollIntoViewIfNeeded()
        await page.waitForTimeout(600)
        await f.check('specs')
        await scrollTo(page, 'bottom', 1200)
        await f.check('bottom', { covered: true })
        // 3D viewer
        await scrollTo(page, 0, 600)
        const view3d = page.getByRole('button', { name: 'View in 3D' })
        if (await view3d.isVisible()) {
          await view3d.click()
          await expect(page.getByTestId('viewer-3d')).toBeVisible()
          await page.waitForTimeout(3500)
          await f.inView('3d', page.getByTestId('viewer-3d'), '3D viewer')
          const c = await page.getByTestId('viewer-3d').locator('canvas').first().boundingBox().catch(() => null)
          const g = await page.getByTestId('viewer-3d').boundingBox()
          if (c && g && (c.width < g.width - 4 || c.height < g.height * 0.6)) f.fail('3d', `3D canvas ${Math.round(c.width)}×${Math.round(c.height)} does not fill its frame ${Math.round(g.width)}×${Math.round(g.height)}`)
          await f.check('3d')
        }
        f.done()
      })

      test('bag drawer and quick view', async ({ page }) => {
        test.skip(!want('bag'))
        const f = new Findings(page, vp, theme, 'bag')
        await setupCheckout(page)
        await page.goto('/')
        await settle(page, 1500)
        await page.getByRole('button', { name: /^Bag, \d+ items$/ }).first().click()
        const drawer = page.getByRole('dialog', { name: 'Shopping bag' })
        await expect(drawer).toBeVisible()
        await expect(page.getByTestId('bag-line')).toHaveCount(1)
        await page.waitForTimeout(1000)
        await f.dialogFits('bag', '[role="dialog"][aria-label="Shopping bag"]')
        await f.inView('bag', drawer.getByRole('button', { name: /^Checkout/ }), 'checkout button', true)
        await f.check('bag', { scope: '[role="dialog"][aria-label="Shopping bag"]' })
        // light mode: the drawer is a solid surface (no page haze bleeding through)
        const bg = await drawer.evaluate((el) => getComputedStyle(el).backgroundColor)
        const alpha = /rgba?\([^)]*?,\s*([\d.]+)\)$/.exec(bg)?.[1]
        if (/^rgba/.test(bg) && Number(alpha) < 0.99 && theme === 'light') f.fail('bag', `drawer background is see-through (${bg})`)
        await page.getByRole('button', { name: 'Wishlist (0)' }).click()
        await page.waitForTimeout(600)
        await f.check('wishlist', { scope: '[role="dialog"][aria-label="Wishlist"]' })
        await page.keyboard.press('Escape')
        await page.waitForTimeout(700)

        // quick view from the featured products
        await section(page, 'products')
        await page.getByRole('button', { name: /in 3D quick view$/ }).first().click()
        const qv = page.getByRole('dialog', { name: /quick view$/ })
        await expect(qv).toBeVisible()
        await page.waitForTimeout(2500)
        await f.dialogFits('quick-view', '[role="dialog"][aria-label$="quick view"]')
        await f.inView('quick-view', qv.getByRole('button', { name: 'Close quick view' }), 'quick view close', true)
        await f.check('quick-view', { scope: '[role="dialog"][aria-label$="quick view"]' })
        await qv.evaluate((el) => {
          const s = [el, ...Array.from(el.querySelectorAll('*'))].find((n) => /(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight)
          s?.scrollTo(0, s.scrollHeight)
        })
        await page.waitForTimeout(500)
        await f.check('quick-view-end', { scope: '[role="dialog"][aria-label$="quick view"]' })
        f.done()
      })

      test('checkout and order confirmation', async ({ page }) => {
        test.skip(!want('checkout'))
        const f = new Findings(page, vp, theme, 'checkout')
        await setupCheckout(page)
        await page.goto('/checkout')
        await expect(page.getByTestId('summary-line')).toHaveCount(1)
        await settle(page)
        await headerClear(page, f, 'top', page.getByRole('heading', { level: 1 }).first())
        await f.check('top')
        await page.getByRole('form', { name: 'Checkout' }).getByLabel('Postal code', { exact: true }).scrollIntoViewIfNeeded()
        await page.waitForTimeout(400)
        await f.check('form')
        await page.getByTestId('place-order').scrollIntoViewIfNeeded()
        await page.waitForTimeout(400)
        await f.inView('summary', page.getByTestId('place-order'), 'place order', true)
        await f.check('summary')
        await scrollTo(page, 'bottom', 800)
        await f.check('bottom', { covered: true })

        await page.goto('/order/NX-10040?phone=%2B923001234567')
        await expect(page.getByTestId('order-confirmation')).toBeVisible()
        await settle(page, 1200)
        await f.check('order')
        await scrollTo(page, 900)
        await f.check('order-2')
        await scrollTo(page, 'bottom', 800)
        await f.check('order-bottom', { covered: true })
        f.done()
      })

      test('track and return request', async ({ page }) => {
        test.skip(!want('track'))
        const f = new Findings(page, vp, theme, 'track')
        const api = await mockApi(page)
        await mockOrdersApi(page, { api })
        await page.goto('/track')
        await settle(page)
        await headerClear(page, f, 'form', page.getByRole('heading', { level: 1 }).first())
        await f.check('form')
        await page.goto('/track?number=NX-10039&phone=03001234567')
        await expect(page.getByTestId('tracking-number-heading')).toHaveText('NX-10039')
        await settle(page)
        await f.check('order')
        await page.getByTestId('timeline').scrollIntoViewIfNeeded()
        await page.waitForTimeout(400)
        await f.check('timeline')
        await page.getByTestId('request-return').scrollIntoViewIfNeeded()
        await page.getByTestId('request-return').click()
        await expect(page.getByTestId('return-dialog')).toBeVisible()
        await page.waitForTimeout(900)
        await f.dialogFits('return', '[data-testid="return-dialog"]')
        await f.check('return', { scope: '[data-testid="return-dialog"]' })
        await page.getByTestId('return-dialog').evaluate((el) => {
          const s = [el, ...Array.from(el.querySelectorAll('*'))].find((n) => /(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight)
          s?.scrollTo(0, s.scrollHeight)
        })
        await page.waitForTimeout(400)
        await f.check('return-end', { scope: '[data-testid="return-dialog"]' })
        f.done()
      })

      test('account pages', async ({ page }) => {
        test.skip(!want('account'))
        test.setTimeout(150_000)
        const f = new Findings(page, vp, theme, 'account')
        const api = await mockApi(page)
        await mockOrdersApi(page, { api })
        const pages: [string, string][] = [
          ['login', '/account/login'],
          ['register', '/account/register'],
          ['forgot', '/account/forgot-password'],
          ['reset', '/account/reset-password?token=tok_abcdefghijklmnopqrstuvwxyz'],
        ]
        for (const [name, path] of pages) {
          await page.goto(path)
          await settle(page)
          await f.inView(name, page.getByRole('heading', { level: 1 }).first(), `${name} heading`)
          await f.check(name)
          const submit = page.locator('form button[type="submit"]').first()
          await submit.scrollIntoViewIfNeeded()
          await f.inView(name, submit, `${name} submit`, true)
          if (name === 'login') {
            await submit.click()
            await page.waitForTimeout(500)
            await f.check('login-errors')
          }
        }
        // signed in
        await setMockCustomer(page, api, AYESHA)
        await page.goto('/account')
        await expect(page.getByTestId('order-row')).toHaveCount(5)
        await settle(page)
        await headerClear(page, f, 'dashboard', page.getByRole('heading', { level: 1 }).first())
        await f.check('dashboard')
        await page.getByLabel('Current password').scrollIntoViewIfNeeded()
        await page.waitForTimeout(400)
        await f.check('change-password')
        await scrollTo(page, 'bottom', 800)
        await f.check('dashboard-bottom', { covered: true })
        await page.goto('/account/orders')
        await settle(page)
        await f.check('orders')
        await page.goto('/account/orders/NX-10039')
        await settle(page)
        await f.check('order-detail')
        f.done()
      })

      test('404', async ({ page }) => {
        test.skip(!want('404'))
        const f = new Findings(page, vp, theme, '404')
        await mockApi(page)
        await page.goto('/no-such-page')
        await settle(page)
        await f.inView('404', page.getByRole('heading', { level: 1 }).first(), '404 heading')
        await f.check('404')
        f.done()
      })
    })
  }
}
