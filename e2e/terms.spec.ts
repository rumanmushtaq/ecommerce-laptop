import { expect, test } from '@playwright/test'
import { acceptTerms, mockApi } from './mock-api'

test.describe('terms at sign-up', () => {
  test('sign-up unlocks only after scrolling the terms and accepting', async ({ page }) => {
    await mockApi(page)
    await page.goto('/account/register')
    const box = page.getByRole('checkbox', { name: /I have read and agree/ })
    const signUp = page.getByRole('button', { name: 'Create account' })
    const dialog = page.getByRole('dialog', { name: 'Terms & Conditions' })
    await expect(signUp).toBeDisabled()

    await box.click()
    await expect(dialog).toBeVisible()
    await expect(box).not.toBeChecked()
    await expect(dialog.getByRole('heading', { level: 3 })).toHaveCount(10)
    const accept = dialog.getByRole('button', { name: 'Accept' })
    await expect(accept).toBeDisabled()

    await dialog.getByRole('region').hover()
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 500)
      await page.waitForTimeout(80)
    }
    await expect(accept).toBeEnabled()
    await accept.click()
    await expect(dialog).toBeHidden()
    await expect(box).toBeChecked()
    await expect(signUp).toBeEnabled()

    // Unticking locks sign-up again
    await box.click()
    await expect(box).not.toBeChecked()
    await expect(signUp).toBeDisabled()
  })

  for (const how of ['Escape', 'Close button', 'backdrop'] as const) {
    test(`leaving with ${how} accepts nothing`, async ({ page }) => {
      await mockApi(page)
      await page.goto('/account/register')
      const dialog = page.getByTestId('terms-dialog')
      await page.getByRole('button', { name: 'Terms & Conditions' }).click()
      await expect(dialog).toBeVisible()
      if (how === 'Escape') await page.keyboard.press('Escape')
      else if (how === 'backdrop') await page.mouse.click(8, 8)
      else await dialog.getByRole('button', { name: 'Close' }).click()
      await expect(dialog).toBeHidden()
      await expect(page.getByRole('checkbox', { name: /I have read and agree/ })).not.toBeChecked()
      await expect(page.getByRole('button', { name: 'Create account' })).toBeDisabled()
      // and it opens again
      await acceptTerms(page)
      await expect(page.getByRole('button', { name: 'Create account' })).toBeEnabled()
    })
  }

  test('on a phone the pop-up fits and Accept stays in view', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await mockApi(page)
    await page.goto('/account/register')
    await page.getByRole('checkbox', { name: /I have read and agree/ }).click()
    const dialog = page.getByTestId('terms-dialog')
    await expect(dialog.getByRole('button', { name: 'Accept' })).toBeInViewport({ ratio: 1 })
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(360)
  })
})

test('/terms lists every section and is linked from the footer', async ({ page }) => {
  await mockApi(page)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto('/terms')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('The fine print')
  await expect(page.locator('main section h2')).toHaveCount(10)
  await page.getByRole('navigation', { name: 'Terms sections' }).getByRole('link', { name: 'Warranty' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Warranty' })).toBeInViewport()
  await expect(page.getByRole('link', { name: 'Warranty', exact: true })).toHaveAttribute('aria-current', 'location')
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Terms & Conditions' })).toHaveAttribute('href', '/terms')
  expect(errors).toEqual([])
})
