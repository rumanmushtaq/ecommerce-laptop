import type { Page, Route } from '@playwright/test'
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
    if (reply.delayMs) await new Promise((r) => setTimeout(r, reply.delayMs))
    await route.fulfill({
      status: reply.status,
      contentType: 'application/json',
      body: reply.body === undefined ? '' : JSON.stringify(reply.body),
    })
  })
  return api
}

/** Simulates the API being down: every /api request fails at the network level. */
export async function apiDown(page: Page) {
  await page.route('**/api/**', (route) => route.abort('connectionrefused'))
}
