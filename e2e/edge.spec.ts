import { expect, test, type Page } from '@playwright/test'
import { AYESHA, apiDown, mockApi } from './mock-api'

async function expectNoHorizontalScroll(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll).toBeLessThanOrEqual(client)
}

test.describe('edge cases', () => {
  test('/account signed out redirects to login with next=/account', async ({ page }) => {
    await mockApi(page)
    await page.goto('/account')
    await expect(page).toHaveURL(/\/account\/login\?next=(\/|%2F)account$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome back.')
  })

  test('expired access token is refreshed once, then the request is retried', async ({ page }) => {
    let meCalls = 0
    const api = await mockApi(page, {
      customer: AYESHA,
      overrides: {
        // First /me hits an expired access cookie; after the refresh it succeeds
        'GET /account/me': () => (++meCalls === 1 ? { status: 401, body: { statusCode: 401, code: 'UNAUTHENTICATED', message: 'Expired' } } : undefined),
        'POST /account/refresh': (_b, a) => ({ status: 200, body: a.customer, delayMs: 300 }),
      },
    })
    await page.goto('/account')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Hello, Ayesha.')
    expect(api.count('POST /account/refresh')).toBe(1)
    expect(api.last('POST /account/refresh')!.headers['x-noctis-csrf']).toBe('1')
  })

  test('API down: login page renders and explains calmly on submit', async ({ page }) => {
    await apiDown(page)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto('/account/login')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome back.')
    await page.getByLabel('Email').fill(AYESHA.email)
    await page.getByLabel('Password', { exact: true }).fill('correct-horse')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByTestId('form-error')).toContainText("We can't reach the store right now")
    expect(errors).toEqual([])
  })

  test('API down: /account shows a signed-in shopper a calm message with a retry', async ({ page }) => {
    await apiDown(page, { signedIn: true })
    await page.goto('/account')
    await expect(page.getByTestId('account-unavailable')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
    await expect(page).toHaveURL(/\/account$/)
  })

  test('API down: a guest (no session cookie) opening /account goes straight to sign in', async ({ page }) => {
    await apiDown(page)
    await page.goto('/account')
    await expect(page).toHaveURL(/\/account\/login\?next=(\/|%2F)account$/)
  })

  test('API down: register, forgot password and verify email still render', async ({ page }) => {
    await apiDown(page)
    await page.goto('/account/register')
    await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible()
    await page.goto('/account/forgot-password')
    await expect(page.getByRole('button', { name: 'Send reset link' })).toBeVisible()
    await page.goto('/account/verify-email?token=tok_abcdefghijklmnopqrstuvwxyz')
    await expect(page.getByTestId('verify-unavailable')).toBeVisible()
  })

  test('API down: landing page still shows the navbar with a sign-in link', async ({ page }) => {
    await apiDown(page)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto('/')
    await expect(page.getByTestId('nav-account')).toHaveAttribute('aria-label', 'Sign in')
    await expect(page.getByTestId('nav-account')).toHaveAttribute('href', '/account/login')
    expect(errors).toEqual([])
  })

  test.describe('390 px layout', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    for (const path of ['/account/login', '/account/register', '/account/forgot-password', '/account/reset-password', '/account/verify-email?token=tok_abcdefghijklmnopqrstuvwxyz']) {
      test(`${path} has no horizontal scroll`, async ({ page }) => {
        await mockApi(page)
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await expectNoHorizontalScroll(page)
      })
    }

    test('/account (signed in) has no horizontal scroll', async ({ page }) => {
      await mockApi(page, { customer: { ...AYESHA, emailVerified: false } })
      await page.goto('/account')
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Hello, Ayesha.')
      await expectNoHorizontalScroll(page)
    })

    test('landing page navbar fits with the account icon', async ({ page }) => {
      await mockApi(page)
      await page.goto('/')
      const icon = page.getByTestId('nav-account')
      await expect(icon).toBeVisible()
      const box = (await icon.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(390)
      await expectNoHorizontalScroll(page)
    })
  })
})
