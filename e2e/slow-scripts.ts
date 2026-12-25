import type { Page } from '@playwright/test'

/** Holds the page's scripts back, as on a slow connection: the HTML is there, React is not. */
export async function holdScripts(page: Page) {
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/_next/static/**/*.js', async (route) => {
    await released
    await route.continue().catch(() => {})
  })
  return () => release()
}
