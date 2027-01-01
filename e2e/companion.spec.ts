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
  // Scroll events on every frame from the first moment, without a single pause
  await page.addInitScript(() => {
    const go = () => {
      window.scrollBy(0, 2)
      window.dispatchEvent(new Event('scroll'))
      requestAnimationFrame(go)
    }
    requestAnimationFrame(go)
  })
  await page.goto('/')
  await expect(page.locator('div.fixed.inset-0:has(canvas)')).toHaveCSS('opacity', '1', { timeout: 40_000 })
})
