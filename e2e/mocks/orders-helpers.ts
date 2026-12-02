import { expect, type Page } from '@playwright/test'
import type { SessionCustomer } from '../../src/shared'
import { mockApi } from '../mock-api'
import { mockOrdersApi } from './orders-api'
import { MOUSE, STUDIO, ZEPHYRUS } from './product-fixtures'
import { mockStore, seedBag } from './product-routes'

type Product = typeof STUDIO
type BagSeed = Parameters<typeof seedBag>[1][number]

export const bagLine = (p: Product, quantity = 1, variantIndex = 0): BagSeed => {
  const v = p.variants[variantIndex]
  return { variantId: v.id, slug: p.slug, productName: p.name, variantName: v.name, sku: v.sku, image: v.image ?? p.images[0]?.url ?? null, price: v.price, compareAtPrice: v.compareAtPrice, quantity }
}

/** Rs 805,000 — over the free-delivery line. */
export const STUDIO_LINE = bagLine(STUDIO)
/** Rs 25,000 — under it (Rs 500 delivery). */
export const MOUSE_LINE = bagLine(MOUSE)
export const ZEPHYRUS_LINE = bagLine(ZEPHYRUS)

/** Account API, store API and orders API mocked; the bag pre-filled (pass [] for an empty bag). */
export async function setupCheckout(
  page: Page,
  { customer = null, bag = [STUDIO_LINE], orders = {} }: { customer?: SessionCustomer | null; bag?: BagSeed[]; orders?: Omit<Parameters<typeof mockOrdersApi>[1] & object, 'api'> } = {},
) {
  const api = await mockApi(page, { customer })
  await mockStore(page)
  const mock = await mockOrdersApi(page, { api, ...orders })
  if (bag.length) await seedBag(page, bag)
  return { api, orders: mock }
}

export const GUEST = {
  name: 'Bilal Ahmed',
  phone: '0321 7654321',
  email: 'bilal@example.com',
  address: 'Flat 3, Gulberg Heights, Main Boulevard',
  city: 'Lahore',
  province: 'Punjab',
  postalCode: '54660',
  note: 'Call when outside',
}

/** The contact + delivery form (the footer has its own email field). */
export const checkoutForm = (page: Page) => page.getByRole('form', { name: 'Checkout' })

export async function fillCheckout(page: Page, values: Partial<typeof GUEST> = GUEST) {
  const v = { ...GUEST, ...values }
  const form = checkoutForm(page)
  await form.getByLabel('Full name', { exact: true }).fill(v.name)
  await form.getByLabel('Mobile number', { exact: true }).fill(v.phone)
  await form.getByLabel(/^Email/).fill(v.email)
  await form.getByLabel('Address', { exact: true }).fill(v.address)
  await form.getByLabel('City', { exact: true }).fill(v.city)
  if (v.province) await form.getByLabel('Province', { exact: true }).selectOption(v.province)
  await form.getByLabel('Postal code', { exact: true }).fill(v.postalCode)
  await form.getByLabel('Delivery note', { exact: true }).fill(v.note)
}

/** The summary shows a server total and the place-order button is ready. */
export async function waitForQuote(page: Page) {
  await expect(page.getByTestId('summary-total')).toBeVisible()
  await expect(page.getByTestId('place-order')).toBeEnabled()
}

/** No horizontal scroll at the current viewport. */
export async function expectNoHorizontalScroll(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }))
  expect(scroll).toBeLessThanOrEqual(width)
}
