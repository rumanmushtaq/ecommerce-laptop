import { expect, test } from '@playwright/test'
import { AYESHA, mockApi, setMockCustomer } from './mock-api'
import { mockOrdersApi } from './mocks/orders-api'
import { expectNoHorizontalScroll, fillCheckout, setupCheckout, waitForQuote } from './mocks/orders-helpers'
import { MOUSE } from './mocks/product-fixtures'

test.describe('my orders', () => {
  test('the account page lists orders with status badges; a row opens the tracking view', async ({ page }) => {
    const api = await mockApi(page, { customer: AYESHA })
    await mockOrdersApi(page, { api })
    await page.goto('/account')
    const rows = page.getByTestId('order-row')
    await expect(rows).toHaveCount(5)
    await expect(rows.getByTestId('order-row-number')).toHaveText(['NX-10041', 'NX-10040', 'NX-10039', 'NX-10038', 'NX-10037'])
    await expect(rows.nth(0).getByTestId('status-badge')).toHaveText('Order placed')
    await expect(rows.nth(1).getByTestId('status-badge')).toHaveText('Shipped')
    await expect(rows.nth(3).getByTestId('status-badge')).toHaveText('Cancelled')
    await expect(rows.nth(2)).toContainText(`+ 2 more`)

    await rows.nth(1).click()
    await expect(page).toHaveURL(/\/account\/orders\/NX-10040$/)
    await expect(page.getByTestId('tracking-number-heading')).toHaveText('NX-10040')
    await expect(page.getByTestId('tracking-number')).toHaveText('TCS-7781-2290-55')
    await page.getByRole('link', { name: 'My orders' }).click()
    await expect(page).toHaveURL(/\/account$/)
  })

  test('a return from the account view confirms the phone on the order', async ({ page }) => {
    const api = await mockApi(page, { customer: AYESHA })
    const orders = await mockOrdersApi(page, { api })
    await page.goto('/account/orders/NX-10039')
    await page.getByTestId('request-return').click()
    const dialog = page.getByRole('dialog', { name: 'Request a return' })
    const phone = dialog.getByLabel('Mobile number on the order')
    await expect(phone).toHaveValue('0300 1234567')

    await dialog.getByLabel(MOUSE.name).selectOption('1')
    await dialog.getByLabel('What went wrong?').fill('One of the two mice double-clicks.')
    // A phone that doesn't match the order is pointed out on the field
    await phone.fill('0311 0000000')
    await dialog.getByRole('button', { name: 'Send return request' }).click()
    await expect(dialog.getByText("That mobile number doesn't match this order.")).toBeVisible()
    await expect(phone).toBeFocused()

    await phone.fill('0300 1234567')
    await dialog.getByRole('button', { name: 'Send return request' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByTestId('return-row')).toContainText('Requested')
    expect(orders.last('POST /returns')?.body).toMatchObject({ number: 'NX-10039', phone: '+923001234567' })
  })

  test('an order that is not yours shows "not found"; signed-out visitors are sent to sign in', async ({ page }) => {
    const api = await mockApi(page, { customer: AYESHA })
    await mockOrdersApi(page, { api })
    await page.goto('/account/orders/NX-99999')
    await expect(page.getByTestId('account-order-not-found')).toContainText("We couldn't find NX-99999 on your account.")

    await setMockCustomer(page, api, null)
    await page.goto('/account/orders/NX-10040')
    await expect(page).toHaveURL(/\/account\/login\?next=%2Faccount%2Forders%2FNX-10040/)
  })

  test('orders list failing shows a retry, not a crash', async ({ page }) => {
    let fail = true
    const api = await mockApi(page, { customer: AYESHA })
    await mockOrdersApi(page, { api, overrides: { 'GET /account/orders': () => (fail ? { status: 503, body: { statusCode: 503, code: 'UNAVAILABLE', message: 'down' } } : undefined) } })
    await page.goto('/account')
    await expect(page.getByTestId('orders-error')).toContainText("We can't reach the store right now")
    fail = false
    await page.getByTestId('orders-error').getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByTestId('order-row')).toHaveCount(5)
  })

  test('an order placed while signed in shows up first in My orders', async ({ page }) => {
    await setupCheckout(page, { customer: AYESHA })
    await page.goto('/checkout')
    await waitForQuote(page)
    await fillCheckout(page, { name: AYESHA.name, phone: '0300 1234567', email: AYESHA.email })
    await page.getByTestId('place-order').click()
    await expect(page.getByTestId('order-number')).toHaveText('NX-10042')
    await page.goto('/account')
    await expect(page.getByTestId('order-row-number').first()).toHaveText('NX-10042')
    await expect(page.getByRole('link', { name: /See all 6 orders/ })).toBeVisible()
    await page.getByRole('link', { name: /See all 6 orders/ }).click()
    await expect(page).toHaveURL(/\/account\/orders$/)
    await expect(page.getByTestId('order-row')).toHaveCount(6)
  })

  test.describe('390 px', () => {
    test.use({ viewport: { width: 390, height: 844 } })
    test('list and detail fit a phone', async ({ page }) => {
      const api = await mockApi(page, { customer: AYESHA })
      await mockOrdersApi(page, { api })
      await page.goto('/account')
      await expect(page.getByTestId('order-row')).toHaveCount(5)
      await expectNoHorizontalScroll(page)
      await page.goto('/account/orders/NX-10040')
      await expect(page.getByTestId('tracking-view')).toBeVisible()
      await expectNoHorizontalScroll(page)
    })
  })
})
