import { expect, test } from '@playwright/test'
import { AYESHA } from './mock-api'
import { bagLine, expectNoHorizontalScroll, fillCheckout, GUEST, MOUSE_LINE, setupCheckout, STUDIO_LINE, waitForQuote } from './mocks/orders-helpers'
import { MOUSE, STUDIO } from './mocks/product-fixtures'

const bagButton = (page: import('@playwright/test').Page) => page.getByRole('button', { name: /^Bag, \d+ items$/ }).first()

test.describe('checkout — happy paths', () => {
  test('guest checkout → confirmation → tracking', async ({ page }) => {
    const { orders } = await setupCheckout(page)
    await page.goto('/checkout')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Almost')
    await waitForQuote(page)
    await expect(page.getByTestId('summary-line')).toHaveCount(1)
    await expect(page.getByTestId('summary-line-name')).toHaveText(STUDIO.name)
    await expect(page.getByTestId('summary-total')).toHaveText('Rs 805,000')
    await expect(page.getByTestId('payment-cod')).toContainText('Cash on delivery')
    await expect(page.getByTestId('payment-cod')).toContainText('Card and online payments are coming soon')
    await expect(page.getByText('We send your receipt and tracking link here.')).toBeVisible()

    await fillCheckout(page)
    await page.getByTestId('place-order').click()

    await expect(page).toHaveURL(/\/order\/NX-10042\?phone=%2B923217654321$/)
    await expect(page.getByTestId('order-number')).toHaveText('NX-10042')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Thank you, Bilal.')
    await expect(page.getByTestId('cash-due')).toContainText('Rs 805,000')
    await expect(page.getByTestId('delivery-estimate')).toContainText('2–4 days')
    await expect(page.getByText(`We've emailed your receipt to ${GUEST.email}`)).toBeVisible()
    await expect(page.getByTestId('order-item-name')).toHaveText(STUDIO.name)
    await expect(page.getByTestId('ship-to')).toContainText('Lahore, Punjab')
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 0 items')

    const nudge = page.getByTestId('create-account-link')
    await expect(nudge).toHaveAttribute('href', /email=bilal%40example.com/)
    await expect(nudge).toHaveAttribute('href', /name=Bilal\+Ahmed/)

    const body = orders.last('POST /checkout')?.body as Record<string, unknown>
    expect(body).toMatchObject({
      name: GUEST.name,
      phone: '+923217654321',
      email: GUEST.email,
      address: GUEST.address,
      city: 'Lahore',
      province: 'Punjab',
      postalCode: '54660',
      note: GUEST.note,
      lines: [{ variantId: STUDIO.variants[0].id, quantity: 1 }],
      expectedTotal: 80_500_000,
    })
    expect(body.promoCode).toBeUndefined()

    await page.getByTestId('track-order-link').click()
    await expect(page).toHaveURL(/\/track\?number=NX-10042&phone=%2B923217654321/)
    await expect(page.getByTestId('tracking-view')).toBeVisible()
    await expect(page.getByTestId('timeline-step').first()).toHaveAttribute('data-state', 'current')
    await expect(page.getByLabel('Mobile number', { exact: true })).toHaveValue('0321 7654321')

    // The account nudge pre-fills registration
    await page.goBack()
    await page.getByTestId('create-account-link').click()
    await expect(page).toHaveURL(/\/account\/register/)
    await expect(page.getByLabel('Email')).toHaveValue(GUEST.email)
    await expect(page.getByLabel('Full name')).toHaveValue(GUEST.name)
  })

  test('the bag drawer\'s Checkout button opens /checkout', async ({ page }) => {
    await setupCheckout(page)
    await page.goto('/product/noctis-studio-16')
    await bagButton(page).click()
    await page.getByRole('dialog', { name: 'Shopping bag' }).getByRole('button', { name: /Checkout/ }).click()
    await expect(page).toHaveURL(/\/checkout$/)
    await waitForQuote(page)
  })

  test('signed-in checkout is pre-filled from the account and the last order', async ({ page }) => {
    const { orders } = await setupCheckout(page, { customer: AYESHA })
    await page.goto('/checkout')
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue(AYESHA.name)
    await expect(page.getByLabel('Mobile number', { exact: true })).toHaveValue('0300 1234567')
    await expect(page.getByRole('form', { name: 'Checkout' }).getByLabel('Email', { exact: true })).toHaveValue(AYESHA.email)
    await expect(page.getByLabel('City', { exact: true })).toHaveValue('Lahore')
    await expect(page.getByLabel('Province', { exact: true })).toHaveValue('Punjab')
    await page.getByLabel('Address', { exact: true }).fill('House 12, Street 4, Block B, DHA Phase 5')
    await waitForQuote(page)
    await page.getByTestId('place-order').click()
    await expect(page.getByTestId('order-number')).toHaveText('NX-10042')
    await expect(page.getByTestId('account-nudge')).toHaveCount(0)
    expect(orders.count('POST /checkout')).toBe(1)
    expect(orders.state.orders[0].mine).toBe(true)
  })

  test('free delivery over Rs 100,000; flat Rs 500 under it with a hint', async ({ page }) => {
    await setupCheckout(page, { bag: [MOUSE_LINE] })
    await page.goto('/checkout')
    await waitForQuote(page)
    await expect(page.getByTestId('summary-shipping')).toHaveText('Rs 500')
    await expect(page.getByTestId('free-delivery-hint')).toHaveText('Add Rs 75,000 more for free delivery.')
    await expect(page.getByTestId('summary-total')).toHaveText('Rs 25,500')

    await page.goto('/product/noctis-studio-16')
    await page.getByTestId('add-to-bag').click()
    await page.goto('/checkout')
    await waitForQuote(page)
    await expect(page.getByTestId('summary-line')).toHaveCount(2)
    await expect(page.getByTestId('summary-shipping')).toHaveText('Free')
    await expect(page.getByTestId('free-delivery-hint')).toHaveCount(0)
    await expect(page.getByTestId('summary-total')).toHaveText('Rs 830,000')
  })
})

test.describe('checkout — promo codes', () => {
  test('apply, remove, unknown and expired codes', async ({ page }) => {
    const { orders } = await setupCheckout(page)
    await page.goto('/checkout')
    await waitForQuote(page)
    const promo = page.getByLabel('Promo code')

    await promo.fill('bogus')
    await page.getByRole('button', { name: 'Apply' }).click()
    await expect(page.getByText("We don't recognise that code.")).toBeVisible()
    await expect(promo).toHaveAttribute('aria-invalid', 'true')

    await promo.fill('EXPIRED')
    await promo.press('Enter')
    await expect(page.getByText('This code expired on 1 November.')).toBeVisible()
    await expect(page.getByTestId('summary-discount')).toHaveCount(0)

    await promo.fill('night10')
    await page.getByRole('button', { name: 'Apply' }).click()
    await expect(page.getByTestId('promo-applied')).toContainText('NIGHT10')
    await expect(page.getByTestId('promo-applied')).toContainText('10% off your order')
    await expect(page.getByTestId('summary-discount')).toHaveText('−Rs 80,500')
    await expect(page.getByTestId('summary-total')).toHaveText('Rs 724,500')
    await expect(page.getByTestId('summary-shipping')).toHaveText('Free')

    await page.getByRole('button', { name: 'Remove promo code NIGHT10' }).click()
    await expect(page.getByTestId('summary-discount')).toHaveCount(0)
    await expect(page.getByTestId('summary-total')).toHaveText('Rs 805,000')
    await expect(page.getByLabel('Promo code')).toHaveValue('')

    // Applied again and used for the order
    await page.getByLabel('Promo code').fill('NIGHT10')
    await page.getByRole('button', { name: 'Apply' }).click()
    await expect(page.getByTestId('summary-total')).toHaveText('Rs 724,500')
    await fillCheckout(page)
    await page.getByTestId('place-order').click()
    await expect(page.getByTestId('order-number')).toHaveText('NX-10042')
    expect(orders.last('POST /checkout')?.body).toMatchObject({ promoCode: 'NIGHT10', expectedTotal: 72_450_000 })
  })

  test('a typed but not applied code must be applied or cleared first', async ({ page }) => {
    const { orders } = await setupCheckout(page)
    await page.goto('/checkout')
    await waitForQuote(page)
    await fillCheckout(page)
    await page.getByLabel('Promo code').fill('NIGHT10')
    await page.getByTestId('place-order').click()
    await expect(page.getByText('Tap Apply to use this code, or clear it')).toBeVisible()
    await expect(page.getByLabel('Promo code')).toBeFocused()
    expect(orders.count('POST /checkout')).toBe(0)
  })

  test('a promo that stops qualifying when the bag shrinks is removed with the reason', async ({ page }) => {
    await setupCheckout(page, { bag: [bagLine(STUDIO, 3, 0)] })
    await page.goto('/checkout')
    await waitForQuote(page)
    await page.getByLabel('Promo code').fill('BIGSPEND')
    await page.getByRole('button', { name: 'Apply' }).click()
    await expect(page.getByTestId('summary-discount')).toHaveText('−Rs 20,000')
    // Lower the quantity in the bag drawer: under the Rs 2,000,000 minimum now
    await page.getByRole('button', { name: 'Edit bag' }).click()
    await page.getByRole('dialog', { name: 'Shopping bag' }).getByRole('button', { name: 'Decrease quantity' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByText('Spend Rs 2,000,000 or more to use this code.')).toBeVisible()
    await expect(page.getByTestId('summary-discount')).toHaveCount(0)
    await expect(page.getByTestId('summary-total')).toHaveText('Rs 1,610,000')
  })
})

test.describe('checkout — validation', () => {
  test('empty form: every required field explains itself and focus goes to the first', async ({ page }) => {
    const { orders } = await setupCheckout(page)
    await page.goto('/checkout')
    await waitForQuote(page)
    await page.getByTestId('place-order').click()
    await expect(page.getByLabel('Full name', { exact: true })).toBeFocused()
    await expect(page.getByText('At least 2 characters')).toBeVisible()
    await expect(page.getByText('Enter a Pakistani mobile number, e.g. 0300 1234567')).toBeVisible()
    await expect(page.getByText('House, street and area (at least 10 characters)')).toBeVisible()
    await expect(page.getByText('Enter your city')).toBeVisible()
    await expect(page.getByText('Choose your province')).toBeVisible()
    expect(orders.count('POST /checkout')).toBe(0)
  })

  test('bad phone, short address, missing province, bad postal code; focus to the first wrong field', async ({ page }) => {
    const { orders } = await setupCheckout(page)
    await page.goto('/checkout')
    await waitForQuote(page)
    await fillCheckout(page, { phone: '12345', address: 'Short st', postalCode: '123', province: '' })
    await page.getByTestId('place-order').click()
    const phone = page.getByLabel('Mobile number', { exact: true })
    await expect(phone).toBeFocused()
    await expect(phone).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByText('Enter a Pakistani mobile number, e.g. 0300 1234567')).toBeVisible()
    await expect(page.getByText('House, street and area (at least 10 characters)')).toBeVisible()
    await expect(page.getByText('Choose your province')).toBeVisible()
    await expect(page.getByText('5 digits')).toBeVisible()
    await expect(page.getByText('At least 2 characters')).toHaveCount(0)
    expect(orders.count('POST /checkout')).toBe(0)

    // Fixing everything places the order; an empty postal code and email are fine
    await phone.fill('+92 300 1112233')
    await page.getByLabel('Address', { exact: true }).fill('House 7, Street 9, Satellite Town')
    await page.getByLabel('Province', { exact: true }).selectOption('Sindh')
    await page.getByLabel('Postal code', { exact: true }).fill('')
    await page.getByRole('form', { name: 'Checkout' }).getByLabel(/^Email/).fill('')
    await page.getByTestId('place-order').click()
    await expect(page.getByTestId('order-number')).toHaveText('NX-10042')
    const body = orders.last('POST /checkout')?.body as Record<string, unknown>
    expect(body.phone).toBe('+923001112233')
    expect(body.province).toBe('Sindh')
    expect(body.postalCode).toBeUndefined()
    expect(body.email).toBeUndefined()
    await expect(page.getByTestId('account-nudge')).toBeVisible()
    await expect(page.getByTestId('create-account-link')).not.toHaveAttribute('href', /email=/)
  })

  test('server field errors land on their inputs', async ({ page }) => {
    await setupCheckout(page, {
      orders: { overrides: { 'POST /checkout': () => ({ status: 400, body: { statusCode: 400, code: 'VALIDATION', message: 'Check the fields', fields: { city: 'We do not deliver to this city yet' } } }) } },
    })
    await page.goto('/checkout')
    await waitForQuote(page)
    await fillCheckout(page)
    await page.getByTestId('place-order').click()
    await expect(page.getByText('We do not deliver to this city yet')).toBeVisible()
    await expect(page.getByLabel('City', { exact: true })).toBeFocused()
  })
})

test.describe('checkout — stock, prices and failures', () => {
  test('OUT_OF_STOCK lowers a line, removes a sold-out one, and the retry goes through', async ({ page }) => {
    const g322 = STUDIO.variants[1]
    const { orders } = await setupCheckout(page, { bag: [bagLine(STUDIO, 3, 1), MOUSE_LINE] })
    await page.goto('/checkout')
    await waitForQuote(page)
    orders.state.stock[g322.id] = 1
    orders.state.stock[MOUSE.variants[0].id] = 0
    await fillCheckout(page)
    await page.getByTestId('place-order').click()

    const alert = page.getByTestId('checkout-error')
    await expect(alert).toContainText('Some items sold out while you were checking out.')
    await expect(alert).toContainText(`${MOUSE.name} sold out and was removed.`)
    await expect(page.getByTestId('summary-line')).toHaveCount(1)
    await expect(page.getByTestId('summary-line-note')).toHaveText('Only 1 left')
    await expect(page.getByTestId('summary-line-qty')).toHaveText('1 × Rs 869,000')
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 1 items')
    await expect(page.getByTestId('summary-total')).toHaveText('Rs 869,000')

    await page.getByTestId('place-order').click()
    await expect(page.getByTestId('order-number')).toHaveText('NX-10042')
    expect(orders.count('POST /checkout')).toBe(2)
    expect(orders.last('POST /checkout')?.body).toMatchObject({ lines: [{ variantId: g322.id, quantity: 1 }], expectedTotal: 86_900_000 })
  })

  test('a quote cut to stock updates the bag and says why', async ({ page }) => {
    const { orders } = await setupCheckout(page, { bag: [bagLine(STUDIO, 5, 1), MOUSE_LINE] })
    orders.state.stock[MOUSE.variants[0].id] = 0
    await page.goto('/checkout')
    await waitForQuote(page)
    const notice = page.getByTestId('bag-adjusted')
    await expect(notice).toContainText(`${MOUSE.name} is sold out and left your bag.`)
    await expect(notice).toContainText(`Only a few of ${STUDIO.name} are left, so we lowered the quantity.`)
    await expect(page.getByTestId('summary-line')).toHaveCount(1)
    await expect(page.getByTestId('summary-line-qty')).toHaveText('3 × Rs 869,000')
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 3 items')
    await fillCheckout(page)
    await page.getByTestId('place-order').click()
    await expect(page.getByTestId('order-number')).toHaveText('NX-10042')
    expect(orders.last('POST /checkout')?.body).toMatchObject({ lines: [{ variantId: STUDIO.variants[1].id, quantity: 3 }], expectedTotal: 260_700_000 })
  })

  test('PRICE_CHANGED shows the new total and asks before placing', async ({ page }) => {
    const { orders } = await setupCheckout(page)
    await page.goto('/checkout')
    await waitForQuote(page)
    orders.state.prices[STUDIO.variants[0].id] = 82_000_000
    await fillCheckout(page)
    await page.getByTestId('place-order').click()

    const notice = page.getByTestId('price-changed')
    await expect(notice).toContainText('Prices changed while you were checking out.')
    await expect(notice).toContainText('Rs 820,000')
    await expect(notice).toContainText('was Rs 805,000')
    await expect(page.getByTestId('summary-total')).toHaveText('Rs 820,000')
    await expect(page).toHaveURL(/\/checkout$/)
    const button = page.getByTestId('place-order')
    await expect(button).toHaveText(/Place order at Rs 820,000/)

    await button.click()
    await expect(page.getByTestId('order-number')).toHaveText('NX-10042')
    expect(orders.count('POST /checkout')).toBe(2)
    expect(orders.last('POST /checkout')?.body).toMatchObject({ expectedTotal: 82_000_000 })
  })

  test('a double click places exactly one order', async ({ page }) => {
    const { orders } = await setupCheckout(page, { orders: { delayMs: { 'POST /checkout': 700 } } })
    await page.goto('/checkout')
    await waitForQuote(page)
    await fillCheckout(page)
    await page.getByTestId('place-order').dblclick()
    await expect(page.getByTestId('place-order')).toHaveText(/Placing your order/)
    await expect(page.getByTestId('order-number')).toHaveText('NX-10042')
    expect(orders.count('POST /checkout')).toBe(1)
  })

  test('an empty bag shows a friendly way back to the shop', async ({ page }) => {
    await setupCheckout(page, { bag: [] })
    await page.goto('/checkout')
    const empty = page.getByTestId('checkout-empty')
    await expect(empty).toContainText('Your bag is empty')
    await empty.getByRole('link', { name: 'Browse the store' }).click()
    await expect(page).toHaveURL(/\/shop$/)
  })

  test('API down: prices can\'t be confirmed, ordering waits, retry recovers', async ({ page }) => {
    const { orders } = await setupCheckout(page)
    orders.down = true
    await page.goto('/checkout')
    await expect(page.getByTestId('quote-error')).toContainText("We can't reach Noctis right now")
    await expect(page.getByTestId('place-order')).toBeDisabled()
    orders.down = false
    await page.getByTestId('quote-error').getByRole('button', { name: 'Try again' }).click()
    await waitForQuote(page)
    await expect(page.getByTestId('summary-total')).toHaveText('Rs 805,000')
  })

  test('network failure and 429 while placing keep the form and explain calmly', async ({ page }) => {
    const { orders } = await setupCheckout(page)
    await page.goto('/checkout')
    await waitForQuote(page)
    await fillCheckout(page)

    orders.down = true
    await page.getByTestId('place-order').click()
    await expect(page.getByTestId('checkout-error')).toContainText("We can't reach Noctis right now")
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue(GUEST.name)

    orders.down = false
    orders.state.rateLimited = true
    await page.getByTestId('place-order').click()
    await expect(page.getByTestId('checkout-error')).toContainText('Too many attempts')

    orders.state.rateLimited = false
    await page.getByTestId('place-order').click()
    await expect(page.getByTestId('order-number')).toHaveText('NX-10042')
    await expect(bagButton(page)).toHaveAccessibleName('Bag, 0 items')
  })
})

test.describe('checkout — 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('checkout, confirmation and tracking fit a phone without sideways scroll', async ({ page }) => {
    await setupCheckout(page, { bag: [STUDIO_LINE, MOUSE_LINE] })
    await page.goto('/checkout')
    await waitForQuote(page)
    await expectNoHorizontalScroll(page)
    await fillCheckout(page)
    await page.getByTestId('place-order').click()
    await expect(page.getByTestId('order-number')).toBeVisible()
    await expectNoHorizontalScroll(page)
    await page.getByTestId('track-order-link').click()
    await expect(page.getByTestId('tracking-view')).toBeVisible()
    await expectNoHorizontalScroll(page)
  })
})
