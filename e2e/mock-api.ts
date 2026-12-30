import { expect, type Page, type Route } from '@playwright/test'
import type { ApiErrorBody, SessionCustomer } from '../src/shared'

export const AYESHA: SessionCustomer = {
  id: 'cus_1',
  name: 'Ayesha Khan',
  email: 'ayesha@example.com',
  phone: '+923001234567',
  emailVerified: true,
}

export interface Call {
  method: string
  path: string
  body: unknown
  headers: Record<string, string>
}

export interface Reply {
  status: number
  body?: unknown
  delayMs?: number
}

type Handler = (body: unknown, api: MockApi) => Reply | undefined

export const err = (statusCode: number, code: string, message: string, fields?: Record<string, string>): Reply => ({
  status: statusCode,
  body: { statusCode, code, message, ...(fields ? { fields } : {}) } satisfies ApiErrorBody,
})

export interface MockApi {
  customer: SessionCustomer | null
  calls: Call[]
  /** Calls to one endpoint, e.g. count('POST /account/refresh'). */
  count: (key: string) => number
  last: (key: string) => Call | undefined
}

/**
 * Answers every /api/* request in the page like the Noctis API would (see docs/auth-contract.md).
 * `overrides` replace a default handler per "METHOD /path"; return undefined to fall back to the default.
 */
export async function mockApi(
  page: Page,
  { customer = null, overrides = {} }: { customer?: SessionCustomer | null; overrides?: Record<string, Handler> } = {},
): Promise<MockApi> {
  const api: MockApi = {
    customer,
    calls: [],
    count: (key) => api.calls.filter((c) => `${c.method} ${c.path}` === key).length,
    last: (key) => [...api.calls].reverse().find((c) => `${c.method} ${c.path}` === key),
  }

  const unauth = err(401, 'UNAUTHENTICATED', 'Sign in to continue')
  const defaults: Record<string, Handler> = {
    'GET /account/me': () => (api.customer ? { status: 200, body: api.customer } : unauth),
    'POST /account/refresh': () => (api.customer ? { status: 200, body: api.customer } : unauth),
    'POST /account/login': () => {
      api.customer = AYESHA
      return { status: 200, body: AYESHA }
    },
    'POST /account/register': (b) => {
      const { name, email, phone } = b as { name: string; email: string; phone: string }
      api.customer = { id: 'cus_new', name, email, phone, emailVerified: false }
      return { status: 201, body: api.customer }
    },
    'POST /account/logout': () => {
      api.customer = null
      return { status: 204 }
    },
    'PATCH /account/me': (b) => {
      if (!api.customer) return unauth
      api.customer = { ...api.customer, ...(b as object) }
      return { status: 200, body: api.customer }
    },
    'POST /account/change-password': () => ({ status: 204 }),
    'POST /account/forgot-password': () => ({ status: 204 }),
    'POST /account/reset-password': () => ({ status: 204 }),
    'POST /account/verify-email': () => ({ status: 200, body: { ...AYESHA, emailVerified: true } }),
    'POST /account/resend-verification': () => ({ status: 204 }),
    'GET /account/orders': () => (api.customer ? { status: 200, body: { items: [] } } : unauth),
  }

  await syncSessionCookie(page, api)
  await page.route('**/api/**', async (route: Route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname.replace(/^\/api/, '')
    const key = `${req.method()} ${path}`
    let body: unknown = undefined
    try {
      body = req.postDataJSON()
    } catch {
      body = req.postData()
    }
    api.calls.push({ method: req.method(), path, body, headers: req.headers() })
    const reply = overrides[key]?.(body, api) ?? defaults[key]?.(body, api) ?? err(404, 'NOT_FOUND', 'Not found')
    await syncSessionCookie(page, api)
    if (reply.delayMs) await new Promise((r) => setTimeout(r, reply.delayMs))
    await route.fulfill({
      status: reply.status,
      contentType: 'application/json',
      body: reply.body === undefined ? '' : JSON.stringify(reply.body),
    })
  })
  return api
}

/**
 * The real API sets an httpOnly nc_rt cookie on sign-in; the site's proxy turns its presence into the readable
 * nc_session hint that tells the page to ask /account/me. The mock has no real cookies, so it keeps a stand-in
 * nc_rt in step with its signed-in customer.
 */
async function syncSessionCookie(page: Page, api: MockApi) {
  const context = page.context()
  const has = (await context.cookies()).some((c) => c.name === 'nc_rt')
  if (api.customer && !has) {
    const url = new URL(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5191')
    await context.addCookies([
      { name: 'nc_rt', value: 'mock', domain: url.hostname, path: '/', httpOnly: true },
      { name: 'nc_session', value: '1', domain: url.hostname, path: '/' },
    ])
  } else if (!api.customer && has) {
    await context.clearCookies({ name: 'nc_rt' })
    await context.clearCookies({ name: 'nc_session' })
  }
}

/** Signs the mock in or out mid-test (before a page.goto), cookies included. */
export async function setMockCustomer(page: Page, api: MockApi, customer: SessionCustomer | null) {
  api.customer = customer
  await syncSessionCookie(page, api)
}

/** Simulates the API being down: every /api request fails at the network level. */
export async function apiDown(page: Page, { signedIn = false }: { signedIn?: boolean } = {}) {
  // A signed-in shopper has session cookies; a guest has none and never asks the API about a session
  if (signedIn) await syncSessionCookie(page, { customer: AYESHA } as MockApi)
  await page.route('**/api/**', (route) => route.abort('connectionrefused'))
}

/** Ticks the sign-up checkbox the way a shopper does: open the terms, scroll to the end, accept. */
export async function acceptTerms(page: Page) {
  await page.getByRole('checkbox', { name: /I have read and agree/ }).click()
  const dialog = page.getByTestId('terms-dialog')
  await dialog.getByRole('region').evaluate((el) => el.scrollTo(0, el.scrollHeight))
  await dialog.getByRole('button', { name: 'Accept' }).click()
  await expect(dialog).toBeHidden()
}
