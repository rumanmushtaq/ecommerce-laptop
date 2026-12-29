import { expect, test, type Page } from '@playwright/test'
import { mockApi } from './mock-api'
import { mockOrdersApi } from './mocks/orders-api'
import { expectNoHorizontalScroll } from './mocks/orders-helpers'
import { MOUSE, STUDIO, ZEPHYRUS } from './mocks/product-fixtures'

const NOT_FOUND_MESSAGE = "We couldn't find an order with that number and mobile number. Please check both — they're in your confirmation email."

async function setup(page: Page, opts: Parameters<typeof mockOrdersApi>[1] = {}) {
  const api = await mockApi(page)
  return mockOrdersApi(page, { api, ...opts })
}
const steps = (page: Page) => page.getByTestId('timeline-step')
const step = (page: Page, status: string) => page.locator(`[data-testid="timeline-step"][data-status="${status}"]`)

test.describe('track — lookup', () => {
  test('the form finds an order (any phone format, lower-case number) and puts the number, never the phone, in the URL', async ({ page }) => {
    const orders = await setup(page)
    await page.goto('/track')
    await expect(page.getByTestId('track-idle')).toBeVisible()
    await page.getByLabel('Order number').fill('nx-10040')
    await page.getByLabel('Mobile number').fill('+92 300 123 4567')
    await page.getByRole('button', { name: 'Track order' }).click()
    await expect(page).toHaveURL(/\/track\?number=NX-10040$/)
    await expect(page.getByTestId('tracking-number-heading')).toHaveText('NX-10040')
    expect(orders.last('GET /track')?.query.get('phone')).toBe('+923001234567')
  })

  test('a #phone= link (and an old ?phone= one) opens the order, then the phone leaves the address bar; refresh still works', async ({ page }) => {
    const orders = await setup(page)
    await page.goto('/track?number=NX-10040#phone=%2B923001234567')
    await expect(page.getByTestId('tracking-number-heading')).toHaveText('NX-10040')
    await expect(page).toHaveURL(/\/track\?number=NX-10040$/)
    expect(orders.last('GET /track')?.query.get('phone')).toBe('+923001234567')
    await page.reload()
    await expect(page.getByTestId('tracking-number-heading')).toHaveText('NX-10040')

    await page.goto('/track?number=NX-10039&phone=03001234567')
    await expect(page.getByTestId('tracking-number-heading')).toHaveText('NX-10039')
    await expect(page).toHaveURL(/\/track\?number=NX-10039$/)
  })

  test('wrong phone and wrong number get the same calm 404 message', async ({ page }) => {
    await setup(page)
    await page.goto('/track?number=NX-10040&phone=03009999999')
    await expect(page.getByTestId('track-error')).toHaveText(NOT_FOUND_MESSAGE)
    await expect(page.getByTestId('tracking-view')).toHaveCount(0)

    await page.getByLabel('Order number').fill('NX-99999')
    await page.getByLabel('Mobile number').fill('0300 1234567')
    await page.getByRole('button', { name: 'Track order' }).click()
    await expect(page).toHaveURL(/number=NX-99999/)
    await expect(page.getByTestId('track-error')).toHaveText(NOT_FOUND_MESSAGE)

    // And the right pair recovers
    await page.getByLabel('Order number').fill('NX-10040')
    await page.getByRole('button', { name: 'Track order' }).click()
    await expect(page.getByTestId('tracking-view')).toBeVisible()
    await expect(page.getByTestId('track-error')).toHaveCount(0)
  })

  test('malformed number or phone never reaches the API', async ({ page }) => {
    const orders = await setup(page)
    await page.goto('/track')
    await page.getByLabel('Order number').fill('12345')
    await page.getByLabel('Mobile number').fill('555')
    await page.getByRole('button', { name: 'Track order' }).click()
    await expect(page.getByText('Order numbers look like NX-10042')).toBeVisible()
    await expect(page.getByText('Enter a Pakistani mobile number, e.g. 0300 1234567')).toBeVisible()
    await expect(page.getByLabel('Order number')).toBeFocused()

    await page.goto('/track?number=oops&phone=0300')
    await expect(page.getByText('Order numbers look like NX-10042')).toBeVisible()
    expect(orders.count('GET /track')).toBe(0)
  })

  test('API down: a calm message instead of a result', async ({ page }) => {
    const orders = await setup(page)
    orders.down = true
    await page.goto('/track?number=NX-10040&phone=03001234567')
    await expect(page.getByTestId('track-error')).toContainText("We can't reach the store right now")
  })
})

test.describe('track — timelines', () => {
  test('shipped: progress up to Shipped, courier with a copy button, no return yet', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await setup(page)
    await page.goto('/track?number=NX-10040&phone=03001234567')
    await expect(page.getByTestId('status-badge').first()).toHaveText('Shipped')
    await expect(steps(page)).toHaveCount(6)
    for (const s of ['PENDING', 'CONFIRMED', 'PACKED']) await expect(step(page, s)).toHaveAttribute('data-state', 'done')
    await expect(step(page, 'SHIPPED')).toHaveAttribute('data-state', 'current')
    await expect(step(page, 'SHIPPED')).toContainText('Handed to TCS in Lahore')
    await expect(step(page, 'SHIPPED').getByTestId('timeline-date')).toBeVisible()
    await expect(step(page, 'OUT_FOR_DELIVERY')).toHaveAttribute('data-state', 'upcoming')
    await expect(step(page, 'DELIVERED')).toHaveAttribute('data-state', 'upcoming')

    await expect(page.getByTestId('courier-name')).toHaveText('TCS')
    await expect(page.getByTestId('tracking-number')).toHaveText('TCS-7781-2290-55')
    await page.getByRole('button', { name: 'Copy tracking number TCS-7781-2290-55' }).click()
    await expect(page.getByTestId('copy-tracking')).toContainText('Copied')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('TCS-7781-2290-55')

    await expect(page.getByTestId('order-item-name')).toHaveText(ZEPHYRUS.name)
    await expect(page.getByTestId('totals-total')).toHaveText('Rs 611,000')
    await expect(page.getByTestId('totals-shipping')).toHaveText('Free')
    await expect(page.getByTestId('ship-to')).toContainText('House 12, Street 4 …')
    await expect(page.getByTestId('ship-to')).toContainText('Lahore, Punjab')
    await expect(page.getByTestId('ship-to')).not.toContainText('DHA Phase 5')
    await expect(page.getByTestId('request-return')).toHaveCount(0)
    await expect(page.getByTestId('returns-note')).toContainText('Once your order is delivered')
  })

  test('delivered inside the window: all steps done and a return button', async ({ page }) => {
    await setup(page)
    await page.goto('/track?number=NX-10039&phone=03001234567')
    await expect(page.getByTestId('status-badge').first()).toHaveText('Delivered')
    await expect(page.locator('[data-testid="timeline-step"][data-state="done"]')).toHaveCount(6)
    await expect(page.getByTestId('courier')).toContainText('Leopards')
    await expect(page.getByTestId('payment-status')).toContainText('Paid in cash')
    await expect(page.getByTestId('request-return')).toBeVisible()
    await expect(page.getByTestId('order-item')).toHaveCount(2)
  })

  test('delivered outside the window: no return button, the reason instead', async ({ page }) => {
    await setup(page)
    await page.goto('/track?number=NX-10037&phone=03001234567')
    await expect(page.getByTestId('request-return')).toHaveCount(0)
    await expect(page.getByTestId('returns-note')).toContainText('return window for this order has closed')
  })

  test('cancelled: the line stops at the cancellation, shown clearly', async ({ page }) => {
    await setup(page)
    await page.goto('/track?number=NX-10038&phone=03001234567')
    await expect(page.getByTestId('status-badge').first()).toHaveText('Cancelled')
    await expect(page.getByTestId('status-headline')).toContainText('cancelled')
    await expect(steps(page)).toHaveCount(3)
    await expect(step(page, 'CANCELLED')).toHaveAttribute('data-state', 'cancelled')
    await expect(step(page, 'CANCELLED')).toContainText('Cancelled at your request')
    await expect(step(page, 'PACKED')).toHaveCount(0)
    await expect(page.getByTestId('courier')).toHaveCount(0)
    await expect(page.getByTestId('request-return')).toHaveCount(0)
  })
})

test.describe('track — returns', () => {
  const open = async (page: Page) => {
    await page.goto('/track?number=NX-10039&phone=03001234567')
    await page.getByTestId('request-return').click()
    const dialog = page.getByRole('dialog', { name: 'Request a return' })
    await expect(dialog).toBeVisible()
    return dialog
  }

  test('request a return: items, quantity and reason; the list updates', async ({ page }) => {
    const orders = await setup(page)
    const dialog = await open(page)
    await expect(dialog.getByTestId('return-item')).toHaveCount(2)
    // Phone is known from the lookup, so it isn't asked again
    await expect(dialog.getByLabel('Mobile number on the order')).toHaveCount(0)
    await expect(dialog.getByLabel(MOUSE.name).locator('option')).toHaveCount(3)
    await dialog.getByLabel(MOUSE.name).selectOption('2')
    await dialog.getByLabel('What went wrong?').fill('The scroll wheel squeaks on both mice.')
    await dialog.getByRole('button', { name: 'Send return request' }).click()

    await expect(dialog).toHaveCount(0)
    await expect(page.getByTestId('return-sent')).toContainText('Return requested')
    await expect(page.getByTestId('return-row')).toHaveCount(1)
    await expect(page.getByTestId('return-row')).toContainText('Requested')
    expect(orders.last('POST /returns')?.body).toEqual({
      number: 'NX-10039',
      phone: '+923001234567',
      reason: 'The scroll wheel squeaks on both mice.',
      items: [{ orderItemId: 'NX-10039-i2', quantity: 2 }],
    })

    // Only the laptop is left to return now
    await page.getByTestId('request-return').click()
    await expect(page.getByRole('dialog').getByTestId('return-item')).toHaveCount(1)
    await expect(page.getByRole('dialog').getByLabel(STUDIO.name)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByTestId('request-return')).toBeFocused()
  })

  test('nothing chosen and no reason: both explained, nothing sent', async ({ page }) => {
    const orders = await setup(page)
    const dialog = await open(page)
    await dialog.getByRole('button', { name: 'Send return request' }).click()
    await expect(dialog.getByTestId('return-items-error')).toHaveText('Choose at least one item')
    await expect(dialog.getByText('Tell us what went wrong (at least 10 characters)')).toBeVisible()
    expect(orders.count('POST /returns')).toBe(0)
  })

  test('RETURN_OPEN and NOT_RETURNABLE answers are explained in place', async ({ page }) => {
    let answer: 'open' | 'qty' = 'open'
    await setup(page, {
      overrides: {
        'POST /returns': () =>
          answer === 'open'
            ? { status: 409, body: { statusCode: 409, code: 'RETURN_OPEN', message: 'An open return already covers this item.' } }
            : { status: 409, body: { statusCode: 409, code: 'NOT_RETURNABLE', message: 'Too many', fields: { 'items.0.quantity': 'Only 1 left to return' } } },
      },
    })
    const dialog = await open(page)
    await dialog.getByLabel(MOUSE.name).selectOption('1')
    await dialog.getByLabel('What went wrong?').fill('It arrived with a scratch on top.')
    await dialog.getByRole('button', { name: 'Send return request' }).click()
    await expect(dialog.getByTestId('return-error')).toContainText('You already have an open return for this item')

    // The API numbers the rows it got (only the mouse, index 0); the error lands on the mouse's row (index 1 here)
    answer = 'qty'
    await dialog.getByLabel(MOUSE.name).selectOption('2')
    await dialog.getByRole('button', { name: 'Send return request' }).click()
    const mouseRow = dialog.getByTestId('return-item').nth(1)
    await expect(mouseRow).toContainText('Only 1 left to return')
    await expect(dialog.getByTestId('return-item').nth(0)).not.toContainText('Only 1 left')
  })
})

test.describe('track — 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('tracking and the return dialog fit a phone', async ({ page }) => {
    await setup(page)
    await page.goto('/track?number=NX-10039&phone=03001234567')
    await expect(page.getByTestId('tracking-view')).toBeVisible()
    await expectNoHorizontalScroll(page)
    await page.getByTestId('request-return').click()
    await expect(page.getByRole('dialog', { name: 'Request a return' })).toBeVisible()
    await expectNoHorizontalScroll(page)
  })
})
