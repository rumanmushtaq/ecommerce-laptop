import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { AYESHA, mockApi } from './mock-api'
import { setupCheckout } from './mocks/orders-helpers'
import { mockOrdersApi } from './mocks/orders-api'
import { mockStore } from './mocks/product-routes'
import { mockStoreApi } from './mocks/store-api'

/**
 * Design review screenshots of every key page in both themes, desktop + phone. Not an assertion suite: it only runs
 * when THEME_SHOTS_DIR is set, e.g.  THEME_SHOTS_DIR=/tmp/shots npx playwright test theme-shots
 */
const DIR = process.env.THEME_SHOTS_DIR
test.skip(!DIR, 'set THEME_SHOTS_DIR to save theme screenshots')

const VIEWPORTS = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } } as const
const ONLY = process.env.THEME_SHOTS_ONLY // optional page filter, e.g. "landing|shop"

async function settle(page: Page, ms = 900) {
  await page.waitForLoadState('networkidle').catch(() => undefined)
  await page.waitForTimeout(ms)
}

async function shot(page: Page, name: string) {
  mkdirSync(DIR!, { recursive: true })
  await page.screenshot({ path: join(DIR!, `${name}.png`) })
}

/** Scrolls a section to the top of the viewport and lets its reveal animations finish. */
async function section(page: Page, id: string) {
  await page.evaluate((sid) => {
    const el = document.getElementById(sid)
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: 'instant' as ScrollBehavior })
  }, id)
  await page.waitForTimeout(1600)
}

const want = (key: string) => !ONLY || new RegExp(ONLY).test(key)

for (const theme of ['light', 'dark'] as const) {
  for (const [vp, size] of Object.entries(VIEWPORTS)) {
    test.describe(`${theme} · ${vp}`, () => {
      test.use({ colorScheme: theme, viewport: size, reducedMotion: 'no-preference' })
      const tag = `${theme}-${vp}`

      test('landing', async ({ page }) => {
        test.skip(!want('landing'))
        test.setTimeout(240_000)
        await mockApi(page)
        await mockStore(page)
        await page.goto('/')
        await settle(page, 2500)
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
        await shot(page, `landing-${tag}-01-hero`)
        const ids = ['collections', 'products', 'showcase', 'gaming', 'offers', 'why', 'reviews']
        for (const [i, id] of ids.entries()) {
          await section(page, id)
          await shot(page, `landing-${tag}-0${i + 2}-${id}`)
        }
        await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' as ScrollBehavior }))
        await page.waitForTimeout(1600)
        await shot(page, `landing-${tag}-09-footer`)
      })

      test('shop', async ({ page }) => {
        test.skip(!want('shop'))
        await mockApi(page)
        await mockStoreApi(page)
        await page.goto('/shop/laptops')
        await expect(page.getByTestId('product-card').first()).toBeVisible()
        await settle(page)
        await shot(page, `shop-${tag}`)
        await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'instant' as ScrollBehavior }))
        await settle(page, 1200)
        await shot(page, `shop-${tag}-grid`)
      })

      test('product + bag + quick view + search', async ({ page }) => {
        test.skip(!want('product'))
        await mockApi(page)
        await mockStore(page)
        await page.goto('/product/noctis-studio-16')
        await expect(page.getByTestId('product-name')).toBeVisible()
        await settle(page, 1500)
        await shot(page, `product-${tag}`)
        await page.evaluate(() => window.scrollTo({ top: 1000, behavior: 'instant' as ScrollBehavior }))
        await settle(page)
        await shot(page, `product-${tag}-specs`)
        if (vp === 'desktop') {
          await page.getByRole('button', { name: /^Add to bag/ }).first().click()
          await page.getByRole('button', { name: /^Bag, \d+ items$/ }).first().click()
          await settle(page, 1200)
          await shot(page, `bag-${tag}`)
          await page.keyboard.press('Escape')
          await page.waitForTimeout(600)
          await page.keyboard.press('Control+k')
          await page.keyboard.type('stu')
          await settle(page, 1200)
          await shot(page, `search-${tag}`)
          await page.keyboard.press('Escape')
        }
      })

      test('quick view', async ({ page }) => {
        test.skip(!want('quick') || vp !== 'desktop')
        await mockApi(page)
        await mockStore(page)
        await page.goto('/')
        await settle(page, 1500)
        await section(page, 'products')
        await page.getByRole('button', { name: /in 3D quick view$/ }).first().click()
        await settle(page, 3500)
        await shot(page, `quickview-${tag}`)
      })

      test('checkout + confirmation', async ({ page }) => {
        test.skip(!want('checkout'))
        await setupCheckout(page)
        await page.goto('/checkout')
        await expect(page.getByTestId('summary-line')).toHaveCount(1)
        await settle(page)
        await shot(page, `checkout-${tag}`)
        await page.goto('/order/NX-10040?phone=%2B923001234567')
        await settle(page, 1500)
        await shot(page, `order-${tag}`)
      })

      test('track', async ({ page }) => {
        test.skip(!want('track'))
        const api = await mockApi(page)
        await mockOrdersApi(page, { api })
        await page.goto('/track?number=NX-10040&phone=03001234567')
        await expect(page.getByTestId('tracking-number-heading')).toHaveText('NX-10040')
        await settle(page)
        await shot(page, `track-${tag}`)
      })

      test('account', async ({ page }) => {
        test.skip(!want('account'))
        await mockApi(page)
        await page.goto('/account/login')
        await settle(page)
        await shot(page, `login-${tag}`)
        await page.getByRole('button', { name: 'Sign in' }).click()
        await page.waitForTimeout(500)
        await shot(page, `login-errors-${tag}`)
        await page.goto('/account/register')
        await settle(page)
        await shot(page, `register-${tag}`)
      })

      test('menus + drawers', async ({ page }) => {
        test.skip(!want('menus'))
        await mockApi(page)
        await mockStoreApi(page)
        await page.goto('/shop')
        await expect(page.getByTestId('product-card').first()).toBeVisible()
        await settle(page)
        if (vp === 'phone') {
          await page.getByRole('button', { name: 'Open menu' }).click()
          await settle(page, 1000)
          await shot(page, `mobile-menu-${tag}`)
          await page.getByRole('button', { name: 'Close menu' }).click()
          await page.waitForTimeout(800)
          await page.getByRole('button', { name: /^Filters/ }).click()
          await settle(page, 900)
          await shot(page, `filter-drawer-${tag}`)
        } else {
          await page.getByRole('button', { name: 'Categories' }).hover()
          await settle(page, 1000)
          await shot(page, `mega-menu-${tag}`)
        }
      })

      test('account dashboard + returns', async ({ page }) => {
        test.skip(!want('dashboard'))
        const api = await mockApi(page, { customer: AYESHA })
        await mockOrdersApi(page, { api })
        await page.goto('/account')
        await expect(page.getByTestId('order-row')).toHaveCount(5)
        await settle(page)
        await shot(page, `account-${tag}`)
        await page.goto('/track?number=NX-10038&phone=03001234567')
        await settle(page)
        await shot(page, `track-cancelled-${tag}`)
        await page.goto('/track?number=NX-10039&phone=03001234567')
        await page.getByTestId('request-return').click()
        await settle(page, 900)
        await shot(page, `returns-${tag}`)
      })

      test('404', async ({ page }) => {
        test.skip(!want('404'))
        await mockApi(page)
        await page.goto('/no-such-page')
        await settle(page)
        await shot(page, `404-${tag}`)
      })
    })
  }
}
