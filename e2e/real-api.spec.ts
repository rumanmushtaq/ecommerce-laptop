import { expect, test } from '@playwright/test'
import { acceptTerms } from './mock-api'

/**
 * Runs against a live Noctis API only when REAL_API=1, e.g.
 *   REAL_API=1 API_URL=http://127.0.0.1:4000 npx playwright test e2e/real-api.spec.ts
 * (API_URL is read when the site is built, so the config's webServer rebuilds with it.)
 */
test.skip(process.env.REAL_API !== '1', 'set REAL_API=1 (and API_URL) to run against a live API')

test('register → me → logout → login against the live API', async ({ page }) => {
  const stamp = Date.now()
  const email = `e2e+${stamp}@example.com`
  const phone = `03${String(stamp).slice(-9)}`
  const password = `night-owl-${stamp}`

  await page.goto('/account/register')
  await page.getByLabel('Full name').fill('E2E Shopper')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mobile number').fill(phone)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await acceptTerms(page)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/account$/)
  await expect(page.getByTestId('profile-email')).toHaveText(email)

  const me = await page.request.get('/api/account/me')
  expect(me.status()).toBe(200)
  expect((await me.json()).email).toBe(email)

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/$/)
  expect((await page.request.get('/api/account/me')).status()).toBe(401)

  await page.goto('/account/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/account$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hello, E2E.')
})
