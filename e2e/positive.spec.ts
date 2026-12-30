import { expect, test } from '@playwright/test'
import { acceptTerms, AYESHA, mockApi } from './mock-api'

test.describe('positive cases', () => {
  test('phone typed as "+92 300-1234567" is accepted and normalised', async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/account/register')
    await page.getByLabel('Full name').fill('Ayesha Khan')
    await page.getByLabel('Email').fill('ayesha@example.com')
    await page.getByLabel('Mobile number').fill('+92 300-1234567')
    await page.getByLabel('Password', { exact: true }).fill('long-enough-1')
    await acceptTerms(page)
    await page.getByRole('button', { name: 'Create account' }).click()

    await expect(page).toHaveURL(/\/account$/)
    expect((api.last('POST /account/register')!.body as { phone: string }).phone).toBe('+923001234567')
  })

  test('?next= returns to the page after signing in', async ({ page }) => {
    await mockApi(page)
    await page.goto('/account/login?next=%2Faccount%2Fverify-email%3Ftoken%3Dabcdefghijklmnopqrstuvwxyz')
    await page.getByLabel('Email').fill(AYESHA.email)
    await page.getByLabel('Password', { exact: true }).fill('correct-horse')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/account\/verify-email\?token=abcdefghijklmnopqrstuvwxyz$/)
    await expect(page.getByTestId('verify-done')).toBeVisible()
  })

  test('an already signed-in shopper opening the login page goes straight on', async ({ page }) => {
    await mockApi(page, { customer: AYESHA })
    await page.goto('/account/login')
    await expect(page).toHaveURL(/\/account$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Hello, Ayesha.')
  })

  test('resend verification shows a confirmation', async ({ page }) => {
    const api = await mockApi(page, { customer: { ...AYESHA, emailVerified: false } })
    await page.goto('/account')
    await expect(page.getByText('Not verified')).toBeVisible()
    await page.getByRole('button', { name: 'Resend verification' }).click()
    await expect(page.getByTestId('resend-ok')).toContainText(`We've sent a new link to ${AYESHA.email}`)
    await expect(page.getByRole('button', { name: 'Link sent' })).toBeDisabled()
    expect(api.count('POST /account/resend-verification')).toBe(1)
  })

  test('verified email shows the badge', async ({ page }) => {
    await mockApi(page, { customer: AYESHA })
    await page.goto('/account')
    await expect(page.getByText('Verified', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Resend verification' })).toHaveCount(0)
    await expect(page.getByTestId('orders-empty')).toContainText('Orders you place will show here')
  })

  test('profile edit sends only what changed', async ({ page }) => {
    const api = await mockApi(page, { customer: AYESHA })
    await page.goto('/account')
    await page.getByRole('button', { name: 'Edit' }).click()
    const name = page.getByLabel('Full name')
    await name.fill('Ayesha K. Malik')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByTestId('profile-name')).toHaveText('Ayesha K. Malik')
    expect(api.last('PATCH /account/me')!.body).toEqual({ name: 'Ayesha K. Malik' })
  })

  test('change password succeeds and clears the form', async ({ page }) => {
    const api = await mockApi(page, { customer: AYESHA })
    await page.goto('/account')
    await page.getByLabel('Current password').fill('old-password')
    await page.getByLabel('New password', { exact: true }).fill('new-password-9')
    await page.getByLabel('Confirm new password').fill('new-password-9')
    await page.getByRole('button', { name: 'Update password' }).click()
    await expect(page.getByTestId('password-ok')).toBeVisible()
    await expect(page.getByLabel('Current password')).toHaveValue('')
    expect(api.last('POST /account/change-password')!.body).toEqual({ currentPassword: 'old-password', newPassword: 'new-password-9' })
  })

  test('forgot password always confirms after submit', async ({ page }) => {
    await mockApi(page)
    await page.goto('/account/forgot-password')
    await page.getByLabel('Email').fill('Someone@Example.com')
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByTestId('forgot-sent')).toContainText("If an account exists for someone@example.com, we've sent a link")
  })

  test('reset password with a good token, then sign in', async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/account/reset-password?token=tok_abcdefghijklmnopqrstuvwxyz')
    await page.getByLabel('New password', { exact: true }).fill('brand-new-pass')
    await page.getByLabel('Confirm new password').fill('brand-new-pass')
    await page.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByTestId('reset-done')).toBeVisible()
    expect(api.last('POST /account/reset-password')!.body).toEqual({ token: 'tok_abcdefghijklmnopqrstuvwxyz', password: 'brand-new-pass' })
  })

  test('verify email on load', async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/account/verify-email?token=tok_abcdefghijklmnopqrstuvwxyz')
    await expect(page.getByTestId('verify-done')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Email verified.')
    expect(api.count('POST /account/verify-email')).toBe(1)
  })

  test('password show / hide toggle', async ({ page }) => {
    await mockApi(page)
    await page.goto('/account/login')
    const pw = page.getByLabel('Password', { exact: true })
    await pw.fill('secret-value')
    await expect(pw).toHaveAttribute('type', 'password')
    await page.getByRole('button', { name: 'Show password' }).click()
    await expect(pw).toHaveAttribute('type', 'text')
    await page.getByRole('button', { name: 'Hide password' }).click()
    await expect(pw).toHaveAttribute('type', 'password')
  })
})
