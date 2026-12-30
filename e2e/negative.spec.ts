import { expect, test } from '@playwright/test'
import { acceptTerms, AYESHA, err, mockApi } from './mock-api'

test.describe('negative cases', () => {
  test('empty login shows zod messages and sends nothing', async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/account/login')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByText('Enter a valid email')).toBeVisible()
    await expect(page.getByText('Enter your password')).toBeVisible()
    expect(api.count('POST /account/login')).toBe(0)
  })

  test('empty register shows a message on every field', async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/account/register')
    await acceptTerms(page)
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByText('At least 2 characters')).toBeVisible()
    await expect(page.getByText('Enter a valid email')).toBeVisible()
    await expect(page.getByText('Enter a Pakistani mobile number, e.g. 0300 1234567')).toBeVisible()
    await expect(page.getByText('At least 8 characters', { exact: true })).toBeVisible()
    expect(api.count('POST /account/register')).toBe(0)
  })

  test('short password and bad phone are rejected', async ({ page }) => {
    await mockApi(page)
    await page.goto('/account/register')
    await page.getByLabel('Full name').fill('Ayesha Khan')
    await page.getByLabel('Email').fill('ayesha@example.com')
    await page.getByLabel('Mobile number').fill('042 1234567')
    await page.getByLabel('Password', { exact: true }).fill('short')
    await acceptTerms(page)
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByText('At least 8 characters', { exact: true })).toBeVisible()
    await expect(page.getByText('Enter a Pakistani mobile number, e.g. 0300 1234567')).toBeVisible()
    await expect(page).toHaveURL(/\/account\/register$/)
  })

  test('mismatched confirm on reset password', async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/account/reset-password?token=tok_abcdefghijklmnopqrstuvwxyz')
    await page.getByLabel('New password', { exact: true }).fill('brand-new-pass')
    await page.getByLabel('Confirm new password').fill('brand-new-pas')
    await page.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByText("Passwords don't match")).toBeVisible()
    expect(api.count('POST /account/reset-password')).toBe(0)
  })

  test('mismatched confirm and same-as-current on change password', async ({ page }) => {
    await mockApi(page, { customer: AYESHA })
    await page.goto('/account')
    await page.getByLabel('Current password').fill('same-password')
    await page.getByLabel('New password', { exact: true }).fill('same-password')
    await page.getByLabel('Confirm new password').fill('different-one')
    await page.getByRole('button', { name: 'Update password' }).click()
    await expect(page.getByText('Choose a different password')).toBeVisible()
    await page.getByLabel('New password', { exact: true }).fill('another-password')
    await page.getByRole('button', { name: 'Update password' }).click()
    await expect(page.getByText("Passwords don't match")).toBeVisible()
  })

  for (const [code, field, label, message] of [
    ['EMAIL_TAKEN', 'email', 'Email', 'An account with this email already exists'],
    ['PHONE_TAKEN', 'phone', 'Mobile number', 'This number is already registered'],
  ] as const) {
    test(`${code} shows on the ${field} field`, async ({ page }) => {
      await mockApi(page, { overrides: { 'POST /account/register': () => err(409, code, message, { [field]: message }) } })
      await page.goto('/account/register')
      await page.getByLabel('Full name').fill('Ayesha Khan')
      await page.getByLabel('Email').fill('ayesha@example.com')
      await page.getByLabel('Mobile number').fill('03001234567')
      await page.getByLabel('Password', { exact: true }).fill('long-enough-1')
      await acceptTerms(page)
      await page.getByRole('button', { name: 'Create account' }).click()
      const input = page.getByLabel(label, { exact: true })
      await expect(input).toHaveAttribute('aria-invalid', 'true')
      const describedBy = await input.getAttribute('aria-describedby')
      await expect(page.locator(`[id="${describedBy}"]`)).toHaveText(message)
      await expect(page).toHaveURL(/\/account\/register$/)
    })
  }

  test('INVALID_CREDENTIALS shows a message and never tries a refresh', async ({ page }) => {
    const api = await mockApi(page, {
      overrides: { 'POST /account/login': () => err(401, 'INVALID_CREDENTIALS', 'Invalid email or password') },
    })
    await page.goto('/account/login')
    await page.getByLabel('Email').fill(AYESHA.email)
    await page.getByLabel('Password', { exact: true }).fill('wrong-password')
    await page.waitForLoadState('networkidle')
    const refreshesBefore = api.count('POST /account/refresh')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByTestId('form-error')).toContainText("That email and password don't match")
    expect(api.count('POST /account/refresh')).toBe(refreshesBefore)
    await expect(page).toHaveURL(/\/account\/login$/)
  })

  test('INVALID_TOKEN on reset shows the expired state with a way to get a new link', async ({ page }) => {
    await mockApi(page, {
      overrides: { 'POST /account/reset-password': () => err(400, 'INVALID_TOKEN', 'This link is no longer valid') },
    })
    await page.goto('/account/reset-password?token=tok_abcdefghijklmnopqrstuvwxyz')
    await page.getByLabel('New password', { exact: true }).fill('brand-new-pass')
    await page.getByLabel('Confirm new password').fill('brand-new-pass')
    await page.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByTestId('reset-expired')).toBeVisible()
    await page.getByRole('button', { name: 'Request a new link' }).click()
    await expect(page).toHaveURL(/\/account\/forgot-password$/)
  })

  test('missing reset token shows the expired state straight away', async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/account/reset-password')
    await expect(page.getByTestId('reset-expired')).toBeVisible()
    await expect(page.getByLabel('New password', { exact: true })).toHaveCount(0)
    expect(api.count('POST /account/reset-password')).toBe(0)
  })

  test('INVALID_TOKEN on verify email shows the invalid state', async ({ page }) => {
    await mockApi(page, { overrides: { 'POST /account/verify-email': () => err(400, 'INVALID_TOKEN', 'This link is no longer valid') } })
    await page.goto('/account/verify-email?token=tok_abcdefghijklmnopqrstuvwxyz')
    await expect(page.getByTestId('verify-invalid')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign in to get a new link' })).toBeVisible()
  })

  test('a used link opened again by a verified shopper says so instead of "invalid"', async ({ page }) => {
    await mockApi(page, { customer: AYESHA, overrides: { 'POST /account/verify-email': () => err(400, 'INVALID_TOKEN', 'This link is no longer valid') } })
    await page.goto('/account/verify-email?token=tok_abcdefghijklmnopqrstuvwxyz')
    await expect(page.getByTestId('verify-already')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Already verified.')
    await expect(page.getByText('expired')).toHaveCount(0)
  })

  test('WRONG_PASSWORD lands on the current-password field', async ({ page }) => {
    await mockApi(page, {
      customer: AYESHA,
      overrides: {
        'POST /account/change-password': () =>
          err(400, 'WRONG_PASSWORD', 'Your current password is not right', { currentPassword: 'Your current password is not right' }),
      },
    })
    await page.goto('/account')
    await page.getByLabel('Current password').fill('guess-1234')
    await page.getByLabel('New password', { exact: true }).fill('new-password-9')
    await page.getByLabel('Confirm new password').fill('new-password-9')
    await page.getByRole('button', { name: 'Update password' }).click()
    const current = page.getByLabel('Current password')
    await expect(current).toHaveAttribute('aria-invalid', 'true')
    await expect(page.locator(`[id="${await current.getAttribute('aria-describedby')}"]`)).toHaveText('Your current password is not right')
  })

  test('PHONE_TAKEN on profile edit shows on the phone field', async ({ page }) => {
    await mockApi(page, {
      customer: AYESHA,
      overrides: { 'PATCH /account/me': () => err(409, 'PHONE_TAKEN', 'This number is already registered') },
    })
    await page.goto('/account')
    await page.getByRole('button', { name: 'Edit' }).click()
    await page.getByLabel('Mobile number').fill('0333 7654321')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByLabel('Mobile number')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByText('This number is already registered')).toBeVisible()
  })

  test('429 on forgot password shows a wait message', async ({ page }) => {
    await mockApi(page, { overrides: { 'POST /account/forgot-password': () => err(429, 'RATE_LIMITED', 'Too many requests') } })
    await page.goto('/account/forgot-password')
    await page.getByLabel('Email').fill('ayesha@example.com')
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByTestId('form-error')).toContainText('Please wait a few minutes')
    await expect(page.getByTestId('forgot-sent')).toHaveCount(0)
  })

  test('429 on login shows a wait message', async ({ page }) => {
    await mockApi(page, { overrides: { 'POST /account/login': () => err(429, 'RATE_LIMITED', 'Too many requests') } })
    await page.goto('/account/login')
    await page.getByLabel('Email').fill('ayesha@example.com')
    await page.getByLabel('Password', { exact: true }).fill('whatever-1')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByTestId('form-error')).toContainText('Please wait a minute')
  })

  for (const next of ['//evil.com', 'https://evil.com', '/\\evil.com']) {
    test(`?next=${next} is ignored`, async ({ page }) => {
      await mockApi(page)
      await page.goto(`/account/login?next=${encodeURIComponent(next)}`)
      await page.getByLabel('Email').fill(AYESHA.email)
      await page.getByLabel('Password', { exact: true }).fill('correct-horse')
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:5191\/account$/)
    })
  }
})
