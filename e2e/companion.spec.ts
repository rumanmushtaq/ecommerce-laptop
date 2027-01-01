import { expect, test } from '@playwright/test'

test('the travelling 3D laptop starts even when the visitor scrolls straight away', async ({ page }) => {
  test.setTimeout(60_000)
  // Test machines draw without graphics hardware, which the site skips on purpose; report a real card here
  await page.addInitScript(() => {
    const read = WebGL2RenderingContext.prototype.getParameter
    WebGL2RenderingContext.prototype.getParameter = function (name: number) {
      return name === 0x9246 || name === 0x1f01 ? 'Test GPU' : read.call(this, name)
    }
  })
  await page.goto('/')
  const canvas = page.locator('div.fixed.inset-0 canvas')
  // Never pause for longer than a moment until it is there
  await expect(async () => {
    await page.mouse.wheel(0, 120)
    await expect(canvas).toBeAttached({ timeout: 200 })
  }).toPass({ timeout: 15_000, intervals: [150] })
  await expect(page.locator('div.fixed.inset-0:has(canvas)')).toHaveCSS('opacity', '1', { timeout: 30_000 })
})
