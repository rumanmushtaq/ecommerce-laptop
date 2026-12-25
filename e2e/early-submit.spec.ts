import { expect, test } from '@playwright/test'
import { mockApi } from './mock-api'
import { mockStore } from './mocks/product-routes'
import { holdScripts } from './slow-scripts'

test.describe('a form submitted before the page scripts arrive', () => {
  for (const path of ['/account/login', '/account/register']) {
    test(`${path}: the password never reaches the URL`, async ({ page }) => {
      await mockApi(page)
      const urls: string[] = []
      page.on('request', (r) => urls.push(r.url()))
      const release = await holdScripts(page)
      await page.goto(path, { waitUntil: 'commit' })
      const password = page.locator('input[type=password]').first()
      await password.fill('not-a-real-password')
      await password.press('Enter')
      await page.waitForTimeout(500)
      release()
      await expect(page).toHaveURL(new RegExp(`${path}$`))
      expect(urls.filter((u) => u.includes('password='))).toEqual([])
    })
  }

  test('Add to bag still adds the laptop once the page is ready', async ({ page }) => {
    await mockApi(page)
    await mockStore(page)
    const release = await holdScripts(page)
    await page.goto('/product/noctis-studio-16', { waitUntil: 'commit' })
    await page.getByTestId('add-to-bag').click()
    release()
    await expect(page.getByRole('button', { name: /^Bag, 1 items?$/ }).first()).toBeAttached()
    await expect(page).toHaveURL(/\/product\/noctis-studio-16$/)
  })
})
