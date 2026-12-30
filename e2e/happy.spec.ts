import { expect, test } from '@playwright/test'
import { acceptTerms, AYESHA, mockApi } from './mock-api'

test.describe('happy path', () => {
  test('register → lands on /account with the name shown', async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/account/register')
    await page.getByLabel('Full name').fill('Bilal Ahmed')
    await page.getByLabel('Email').fill('bilal@example.com')
    await page.getByLabel('Mobile number').fill('0321 7654321')
    await page.getByLabel('Password', { exact: true }).fill('night-owl-42')
    await acceptTerms(page)
    await page.getByRole('button', { name: 'Create account' }).click()

    await expect(page).toHaveURL(/\/account$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Hello, Bilal.')
    await expect(page.getByTestId('profile-name')).toHaveText('Bilal Ahmed')
    await expect(page.getByTestId('profile-phone')).toHaveText('0321 7654321')
    const call = api.last('POST /account/register')!
    expect(call.body).toEqual({ name: 'Bilal Ahmed', email: 'bilal@example.com', phone: '+923217654321', password: 'night-owl-42' })
    expect(call.headers['x-noctis-csrf']).toBe('1')
  })

  test('login → navbar shows first name → sign out', async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/account/login?next=/')
    await page.getByLabel('Email').fill(AYESHA.email)
    await page.getByLabel('Password', { exact: true }).fill('correct-horse')
    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page).toHaveURL(/\/$/)
    const account = page.getByTestId('nav-account')
    await expect(account).toHaveAttribute('aria-label', 'Account menu for Ayesha')
    await account.click()
    await expect(page.getByTestId('nav-first-name')).toHaveText('Ayesha')
    await expect(page.getByRole('menuitem', { name: 'My account' })).toBeVisible()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()

    await expect(page.getByTestId('nav-account')).toHaveAttribute('aria-label', 'Sign in')
    expect(api.count('POST /account/logout')).toBe(1)
  })
})
