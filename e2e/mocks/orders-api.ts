/**
 * In-memory mock of the Noctis checkout, tracking, returns and shopper-orders API (noctis-api
 * docs/orders-contract.md), for Playwright. Same two transports as store-api.ts:
 *
 *  1. In the browser, with page.route (register AFTER mockApi / mockStore; anything else falls back):
 *       const orders = await mockOrdersApi(page, { api })      // api from mockApi(): signed in when api.customer is set
 *       orders.count('POST /checkout')
 *       orders.state.stock['var_x'] = 1                         // stock the next checkout sees
 *       orders.state.prices['var_x'] = 99_000_000               // price the next checkout sees (PRICE_CHANGED)
 *       orders.down = true                                      // every orders call fails at the network level
 *     `overrides` per "METHOD /path" replace a default answer (return undefined to fall through).
 *
 *  2. Over HTTP: e2e/mocks/store-server.ts routes these paths to handleOrdersRequest (always signed in).
 *
 * Rules mirrored from the contract: shipping Rs 500 flat, free when the subtotal after discount is Rs 100,000 or more;
 * PERCENT = floor(subtotal × value / 100), FIXED = min(value, subtotal); OUT_OF_STOCK / PRICE_CHANGED carry a fresh
 * quote; tracking 404s the same way for a wrong number or a wrong phone; returnable = bought − returned/open requests.
 *
 * Fixture orders (all Ayesha's, phone 0300 1234567): NX-10037 delivered 45 days ago (window closed), NX-10038
 * cancelled, NX-10039 delivered 3 days ago (returnable, 2 items), NX-10040 shipped with TCS, NX-10041 just placed.
 */
import type { Page, Route } from '@playwright/test'
import {
  checkoutSchema,
  returnRequestSchema,
  RETURN_WINDOW_DAYS,
  trackQuerySchema,
  type ApiErrorBody,
  type CheckoutQuote,
  type OrderStatus,
  type PaymentStatus,
  type ReturnStatus,
  type ShopperOrder,
  type TrackingView,
} from '../../src/shared'
import { PRODUCTS } from './product-fixtures'

export const AYESHA_PHONE = '+923001234567'
export const FLAT_FEE = 50_000
export const FREE_OVER = 10_000_000

export const PROMOS: Record<string, { type: 'PERCENT' | 'FIXED'; value: number; description: string; minSubtotal?: number; invalid?: string }> = {
  NIGHT10: { type: 'PERCENT', value: 10, description: '10% off your order' },
  WELCOME5K: { type: 'FIXED', value: 500_000, description: 'Rs 5,000 off your first order' },
  BIGSPEND: { type: 'FIXED', value: 2_000_000, description: 'Rs 20,000 off orders over Rs 2,000,000', minSubtotal: 200_000_000 },
  EXPIRED: { type: 'PERCENT', value: 20, description: 'Old offer', invalid: 'This code expired on 1 November.' },
}

export interface MockOrder {
  number: string
  phone: string
  mine: boolean
  status: OrderStatus
  paymentStatus: PaymentStatus
  placedAt: string
  courier: string | null
  trackingNumber: string | null
  events: { status: OrderStatus; note: string | null; at: string }[]
  items: { id: string; variantId: string; productName: string; variantName: string; image: string | null; quantity: number; unitPrice: number }[]
  subtotal: number
  discount: number
  shippingFee: number
  total: number
  ship: { name: string; email: string | null; address: string; city: string; province: string; postalCode: string | null; note: string | null }
  returns: { id: string; status: ReturnStatus; createdAt: string; refundAmount: number; items: { orderItemId: string; quantity: number }[] }[]
}

export interface OrdersState {
  orders: MockOrder[]
  nextNumber: number
  /** variantId → units left (default: the product fixture's stock) */
  stock: Record<string, number>
  /** variantId → price the API charges now (default: the fixture price) */
  prices: Record<string, number>
  signedIn: () => boolean
  rateLimited: boolean
}

export interface OrdersReply {
  status: number
  body?: unknown
  delayMs?: number
}

const err = (statusCode: number, code: string, message: string, extra: { fields?: Record<string, string>; quote?: CheckoutQuote } = {}): OrdersReply => ({
  status: statusCode,
  body: { statusCode, code, message, ...extra } satisfies ApiErrorBody & { quote?: CheckoutQuote },
})
const notFound = () => err(404, 'NOT_FOUND', "We couldn't find an order with that number and phone.")

// ---------------------------------------------------------------- catalogue

function variantInfo(variantId: string) {
  for (const p of Object.values(PRODUCTS)) {
    const v = p.variants.find((x) => x.id === variantId)
    if (v) return { product: p, variant: v, image: v.image ?? p.images[0]?.url ?? null }
  }
  return null
}

const stockOf = (s: OrdersState, variantId: string) => {
  if (variantId in s.stock) return s.stock[variantId]
  const info = variantInfo(variantId)
  return info?.variant.inStock ? Math.min(9, info.variant.lowStock ?? 9) : 0
}
const priceOf = (s: OrdersState, variantId: string) => s.prices[variantId] ?? variantInfo(variantId)?.variant.price ?? 0

function zodFields(issues: { path: PropertyKey[]; message: string }[]) {
  const fields: Record<string, string> = {}
  for (const i of issues) {
    const key = i.path.map(String).join('.')
    if (!(key in fields)) fields[key] = i.message
  }
  return fields
}

/** Prices lines like POST /checkout/quote. Returns an INVALID_PROMO reply instead when the code can't be used. */
export function priceLines(s: OrdersState, lines: { variantId: string; quantity: number }[], promoCode?: string | null): CheckoutQuote | OrdersReply {
  const out: CheckoutQuote['lines'] = []
  for (const l of lines) {
    const info = variantInfo(l.variantId)
    if (!info) continue
    const price = priceOf(s, l.variantId)
    out.push({ variantId: l.variantId, productName: info.product.name, variantName: info.variant.name, sku: info.variant.sku, image: info.image, price, quantity: l.quantity, lineTotal: price * l.quantity })
  }
  const subtotal = out.reduce((n, l) => n + l.lineTotal, 0)
  let discount = 0
  let promo: CheckoutQuote['promo'] = null
  if (promoCode) {
    const code = promoCode.trim().toUpperCase()
    const p = PROMOS[code]
    if (!p) return err(400, 'INVALID_PROMO', "We don't recognise that code.", { fields: { promoCode: "We don't recognise that code." } })
    if (p.invalid) return err(400, 'INVALID_PROMO', p.invalid, { fields: { promoCode: p.invalid } })
    if (p.minSubtotal && subtotal < p.minSubtotal) {
      const msg = `Spend Rs ${(p.minSubtotal / 100).toLocaleString('en-US')} or more to use this code.`
      return err(400, 'INVALID_PROMO', msg, { fields: { promoCode: msg } })
    }
    discount = p.type === 'PERCENT' ? Math.floor((subtotal * p.value) / 100) : Math.min(p.value, subtotal)
    promo = { code, description: p.description }
  }
  const after = subtotal - discount
  const shippingFee = after >= FREE_OVER || out.length === 0 ? 0 : FLAT_FEE
  return { lines: out, subtotal, discount, shippingFee, total: after + shippingFee, promo, freeShippingGap: Math.max(0, FREE_OVER - after) }
}
const capToStock = (s: OrdersState, lines: { variantId: string; quantity: number }[]) =>
  lines.map((l) => ({ ...l, quantity: Math.min(l.quantity, 9, stockOf(s, l.variantId)) })).filter((l) => l.quantity > 0 && variantInfo(l.variantId))

const isQuote = (q: CheckoutQuote | OrdersReply): q is CheckoutQuote => 'lines' in q

// ---------------------------------------------------------------- views

const openReturn = (r: MockOrder['returns'][number]) => r.status === 'REQUESTED' || r.status === 'APPROVED'
const returnedOrOpen = (o: MockOrder, itemId: string) =>
  o.returns.filter((r) => r.status !== 'REJECTED').reduce((n, r) => n + r.items.filter((i) => i.orderItemId === itemId).reduce((m, i) => m + i.quantity, 0), 0)
const deliveredAt = (o: MockOrder) => o.events.find((e) => e.status === 'DELIVERED')?.at ?? null
const insideWindow = (o: MockOrder) => {
  const at = deliveredAt(o)
  return o.status === 'DELIVERED' && !!at && Date.now() - Date.parse(at) <= RETURN_WINDOW_DAYS * 86_400_000
}

export function toTrackingView(o: MockOrder): TrackingView {
  const items = o.items.map((i) => ({
    id: i.id,
    productName: i.productName,
    variantName: i.variantName,
    image: i.image,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
    lineTotal: i.unitPrice * i.quantity,
    // 0 unless delivered inside the return window (as the API does)
    returnableQuantity: insideWindow(o) ? Math.max(0, i.quantity - returnedOrOpen(o, i.id)) : 0,
  }))
  const parts = o.ship.address.split(',').map((p) => p.trim())
  return {
    number: o.number,
    status: o.status,
    paymentStatus: o.paymentStatus,
    placedAt: o.placedAt,
    courier: o.courier,
    trackingNumber: o.trackingNumber,
    events: o.events,
    items,
    subtotal: o.subtotal,
    discount: o.discount,
    shippingFee: o.shippingFee,
    total: o.total,
    shipTo: { name: o.ship.name, addressHint: `${parts.slice(0, 2).join(', ')}${parts.length > 2 ? ' …' : ''}`, city: o.ship.city, province: o.ship.province },
    canRequestReturn: insideWindow(o) && items.some((i) => i.returnableQuantity > 0),
    returns: [...o.returns].reverse().map(({ id, status, createdAt, refundAmount }) => ({ id, status, createdAt, refundAmount })),
  }
}

const toShopperOrder = (o: MockOrder): ShopperOrder => ({
  number: o.number,
  status: o.status,
  total: o.total,
  itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
  firstItem: o.items[0] ? { productName: o.items[0].productName, image: o.items[0].image } : null,
  placedAt: o.placedAt,
})

// ---------------------------------------------------------------- fixture

const daysAgo = (d: number, h = 0) => new Date(Date.now() - d * 86_400_000 - h * 3_600_000).toISOString()

function fixtureOrder(number: string, status: OrderStatus, ago: number, lines: [string, number][], extra: Partial<MockOrder> = {}): MockOrder {
  const items = lines.map(([variantId, quantity], i) => {
    const info = variantInfo(variantId)!
    return { id: `${number}-i${i + 1}`, variantId, productName: info.product.name, variantName: info.variant.name, image: info.image, quantity, unitPrice: info.variant.price }
  })
  const subtotal = items.reduce((n, i) => n + i.unitPrice * i.quantity, 0)
  const shippingFee = subtotal >= FREE_OVER ? 0 : FLAT_FEE
  return {
    number,
    phone: AYESHA_PHONE,
    mine: true,
    status,
    paymentStatus: status === 'DELIVERED' ? 'PAID' : 'UNPAID',
    placedAt: daysAgo(ago),
    courier: null,
    trackingNumber: null,
    events: [{ status: 'PENDING', note: 'Order placed', at: daysAgo(ago) }],
    items,
    subtotal,
    discount: 0,
    shippingFee,
    total: subtotal + shippingFee,
    ship: { name: 'Ayesha Khan', email: 'ayesha@example.com', address: 'House 12, Street 4, Block B, DHA Phase 5', city: 'Lahore', province: 'Punjab', postalCode: '54000', note: null },
    returns: [],
    ...extra,
  }
}

const progress = (ago: number, steps: OrderStatus[], notes: Partial<Record<OrderStatus, string>> = {}) =>
  steps.map((status, i) => ({ status, note: notes[status] ?? (status === 'PENDING' ? 'Order placed' : null), at: daysAgo(ago - i * 0.5) }))

export function createOrdersState(signedIn: () => boolean = () => true): OrdersState {
  const studio = PRODUCTS['noctis-studio-16'].variants[0].id
  const mouse = PRODUCTS['mx-master-4'].variants[0].id
  const zephyrus = PRODUCTS['rog-zephyrus-g16'].variants[0].id
  const macbook = PRODUCTS['macbook-pro-16'].variants[0].id
  const orders: MockOrder[] = [
    fixtureOrder('NX-10041', 'PENDING', 0, [[macbook, 1]]),
    fixtureOrder('NX-10040', 'SHIPPED', 2, [[zephyrus, 1]], {
      courier: 'TCS',
      trackingNumber: 'TCS-7781-2290-55',
      events: progress(2, ['PENDING', 'CONFIRMED', 'PACKED', 'SHIPPED'], { SHIPPED: 'Handed to TCS in Lahore' }),
    }),
    fixtureOrder('NX-10039', 'DELIVERED', 5, [[studio, 1], [mouse, 2]], {
      courier: 'Leopards',
      trackingNumber: 'LP-55120934',
      events: progress(5, ['PENDING', 'CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED']),
    }),
    fixtureOrder('NX-10038', 'CANCELLED', 10, [[macbook, 1]], {
      events: progress(10, ['PENDING', 'CONFIRMED', 'CANCELLED'], { CANCELLED: 'Cancelled at your request' }),
    }),
    fixtureOrder('NX-10037', 'DELIVERED', 50, [[mouse, 1]], {
      events: progress(47, ['PENDING', 'CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED']),
    }),
  ]
  // NX-10039's DELIVERED event: 3 days ago (inside the window); NX-10037's: 45 days ago (outside)
  orders[2].events[5].at = daysAgo(3)
  orders[4].events[5].at = daysAgo(45)
  return { orders, nextNumber: 10042, stock: {}, prices: {}, signedIn, rateLimited: false }
}

// ---------------------------------------------------------------- router

const ORDER_PATHS = /^\/(checkout(\/quote)?|track|returns|account\/orders(\/[^/]+)?)$/
export const isOrdersPath = (path: string) => ORDER_PATHS.test(path)

/** Answers one orders request (`path` without /api), or null when the path isn't one of these endpoints. */
export function handleOrdersRequest(s: OrdersState, method: string, path: string, query: URLSearchParams, body: unknown): OrdersReply | null {
  if (!isOrdersPath(path)) return null

  if (method === 'POST' && path === '/checkout/quote') {
    const b = (body ?? {}) as { lines?: { variantId: string; quantity: number }[]; promoCode?: string }
    // Like the API: lines cut to what's in stock (max 9), unavailable ones left out
    const q = priceLines(s, capToStock(s, b.lines ?? []), b.promoCode)
    return isQuote(q) ? { status: 200, body: q } : q
  }

  if (method === 'POST' && path === '/checkout') {
    if (s.rateLimited) return err(429, 'RATE_LIMITED', 'Too many requests')
    const parsed = checkoutSchema.safeParse(body)
    if (!parsed.success) return err(400, 'VALIDATION', 'Check the highlighted fields', { fields: zodFields(parsed.error.issues) })
    const input = parsed.data

    // Stock, line by line (the API locks the variants and checks them in one transaction)
    const short: Record<string, string> = {}
    input.lines.forEach((l, i) => {
      const left = stockOf(s, l.variantId)
      if (l.quantity > left) short[`lines.${i}.quantity`] = left <= 0 ? 'Sold out' : `Only ${left} left`
    })
    if (Object.keys(short).length) {
      const capped = capToStock(s, input.lines)
      const fresh = priceLines(s, capped, input.promoCode)
      return err(409, 'OUT_OF_STOCK', 'Some items in your bag sold out.', { fields: short, quote: isQuote(fresh) ? fresh : (priceLines(s, capped) as CheckoutQuote) })
    }
    // Then the promo, then the price (the API's order)
    const priced = priceLines(s, input.lines, input.promoCode)
    if (!isQuote(priced)) return priced
    if (priced.total !== input.expectedTotal) return err(409, 'PRICE_CHANGED', 'Prices changed since you last looked.', { quote: priced })

    const number = `NX-${s.nextNumber++}`
    const now = new Date().toISOString()
    for (const l of input.lines) s.stock[l.variantId] = stockOf(s, l.variantId) - l.quantity
    s.orders.unshift({
      number,
      phone: input.phone,
      mine: s.signedIn(),
      status: 'PENDING',
      paymentStatus: 'UNPAID',
      placedAt: now,
      courier: null,
      trackingNumber: null,
      events: [{ status: 'PENDING', note: 'Order placed', at: now }],
      items: priced.lines.map((l, i) => ({ id: `${number}-i${i + 1}`, variantId: l.variantId, productName: l.productName, variantName: l.variantName, image: l.image, quantity: l.quantity, unitPrice: l.price })),
      subtotal: priced.subtotal,
      discount: priced.discount,
      shippingFee: priced.shippingFee,
      total: priced.total,
      ship: { name: input.name, email: input.email ?? null, address: input.address, city: input.city, province: input.province, postalCode: input.postalCode ?? null, note: input.note ?? null },
      returns: [],
    })
    return { status: 201, body: { number, total: priced.total, trackUrl: `/track?number=${number}&phone=${encodeURIComponent(input.phone)}` } }
  }

  if (method === 'GET' && path === '/track') {
    const parsed = trackQuerySchema.safeParse({ number: query.get('number') ?? '', phone: query.get('phone') ?? '' })
    if (!parsed.success) return err(400, 'VALIDATION', 'Check the highlighted fields', { fields: zodFields(parsed.error.issues) })
    const o = s.orders.find((x) => x.number === parsed.data.number && x.phone === parsed.data.phone)
    return o ? { status: 200, body: toTrackingView(o) } : notFound()
  }

  if (method === 'POST' && path === '/returns') {
    const parsed = returnRequestSchema.safeParse(body)
    if (!parsed.success) return err(400, 'VALIDATION', 'Check the highlighted fields', { fields: zodFields(parsed.error.issues) })
    const r = parsed.data
    const o = s.orders.find((x) => x.number === r.number && x.phone === r.phone)
    if (!o) return notFound()
    if (!insideWindow(o)) return err(409, 'NOT_RETURNABLE', 'This order can no longer be returned.')
    for (const it of r.items) {
      if (o.returns.some((x) => openReturn(x) && x.items.some((i) => i.orderItemId === it.orderItemId)))
        return err(409, 'RETURN_OPEN', 'An open return already covers this item.')
    }
    const fields: Record<string, string> = {}
    r.items.forEach((it, i) => {
      const item = o.items.find((x) => x.id === it.orderItemId)
      const left = item ? item.quantity - returnedOrOpen(o, item.id) : 0
      if (it.quantity > left) fields[`items.${i}.quantity`] = `Only ${left} left to return`
    })
    if (Object.keys(fields).length) return err(409, 'NOT_RETURNABLE', 'Some quantities are more than you can return.', { fields })
    const id = `ret_${o.returns.length + 1}_${o.number}`
    const now = new Date().toISOString()
    o.returns.push({ id, status: 'REQUESTED', createdAt: now, refundAmount: 0, items: r.items })
    o.events.push({ status: o.status, note: 'Return requested', at: now })
    return { status: 201, body: { id, status: 'REQUESTED' } }
  }

  if (method === 'GET' && path === '/account/orders') {
    if (!s.signedIn()) return err(401, 'UNAUTHENTICATED', 'Sign in to continue')
    return { status: 200, body: { items: s.orders.filter((o) => o.mine).sort((a, b) => Date.parse(b.placedAt) - Date.parse(a.placedAt)).map(toShopperOrder) } }
  }

  const own = method === 'GET' && path.match(/^\/account\/orders\/([^/]+)$/)
  if (own) {
    if (!s.signedIn()) return err(401, 'UNAUTHENTICATED', 'Sign in to continue')
    const o = s.orders.find((x) => x.mine && x.number === decodeURIComponent(own[1]).toUpperCase())
    return o ? { status: 200, body: toTrackingView(o) } : err(404, 'NOT_FOUND', 'Order not found')
  }

  return err(404, 'NOT_FOUND', 'Not found')
}

// ---------------------------------------------------------------- page.route transport

export interface OrdersCall {
  method: string
  path: string
  query: URLSearchParams
  body: unknown
}

export interface OrdersMock {
  state: OrdersState
  calls: OrdersCall[]
  count: (key: string) => number
  callsTo: (key: string) => OrdersCall[]
  /** The newest call to one endpoint */
  last: (key: string) => OrdersCall | undefined
  /** While true every orders call fails at the network level */
  down: boolean
}

/**
 * Answers /api/checkout*, /api/track, /api/returns and /api/account/orders* in the page. Pass `api` (from mockApi) so
 * "signed in" follows its customer, or `signedIn` for a fixed answer. Register after mockApi and mockStore.
 */
export async function mockOrdersApi(
  page: Page,
  {
    api,
    signedIn,
    overrides = {},
    delayMs = {},
  }: {
    api?: { customer: unknown }
    signedIn?: boolean
    overrides?: Record<string, (call: OrdersCall, state: OrdersState) => OrdersReply | undefined>
    /** per "METHOD /path" delay, e.g. { 'POST /checkout': 800 } */
    delayMs?: Record<string, number>
  } = {},
): Promise<OrdersMock> {
  const state = createOrdersState(() => (api ? !!api.customer : !!signedIn))
  const mock: OrdersMock = {
    state,
    calls: [],
    count: (key) => mock.callsTo(key).length,
    callsTo: (key) => mock.calls.filter((c) => `${c.method} ${c.path}` === key),
    last: (key) => mock.callsTo(key).at(-1),
    down: false,
  }
  await page.route('**/api/**', async (route: Route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname.replace(/^\/api/, '')
    if (!isOrdersPath(path)) return route.fallback()
    let body: unknown
    try {
      body = req.postDataJSON()
    } catch {
      body = req.postData()
    }
    const call: OrdersCall = { method: req.method(), path, query: url.searchParams, body }
    mock.calls.push(call)
    if (mock.down) return route.abort('connectionrefused')
    const key = `${call.method} ${path}`
    const reply = overrides[key]?.(call, state) ?? handleOrdersRequest(state, call.method, path, url.searchParams, body)!
    const wait = reply.delayMs ?? delayMs[key] ?? 0
    if (wait) await new Promise((r) => setTimeout(r, wait))
    await route.fulfill({ status: reply.status, contentType: 'application/json', body: reply.body === undefined ? '' : JSON.stringify(reply.body) })
  })
  return mock
}
