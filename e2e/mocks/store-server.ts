/**
 * The mock store API the Playwright web server's API_URL points at, for server-rendered pages (/shop, /product).
 * One process, three fixtures (orders-api.ts answers /checkout, /track, /returns and /account/orders):
 * Of the other two, the product-page fixtures (product-fixtures.ts: multi-variant products and the
 * API-down slugs) answer their own slugs and variants; everything else is the shop fixture (store-api.ts).
 *   node_modules/.bin/jiti e2e/mocks/store-server.ts      # MOCK_STORE_PORT, default 4200
 */
import { createServer } from 'node:http'
import { handleStoreRequest } from './store-api'
import { BROKEN_SLUG, DOWN_SLUG, PRODUCTS, quoteFor } from './product-fixtures'
import { createOrdersState, handleOrdersRequest } from './orders-api'
import { createContentState, handleContentRequest } from './content-api'

const port = Number(process.env.MOCK_STORE_PORT ?? 4200)
// Checkout, tracking, returns and shopper orders (orders-api.ts); the HTTP transport counts as signed in
const orders = createOrdersState()
// Site content (announcement, hero, deal, reviews, delivery fees); specs change it via /__mock/content (content-api.ts)
const content = createContentState()
const ownVariants = new Set(Object.values(PRODUCTS).flatMap((p) => p.variants.map((v) => v.id)))

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://mock')
  const method = req.method ?? 'GET'
  const chunks: Buffer[] = []
  req.on('data', (c: Buffer) => chunks.push(c))
  req.on('end', () => {
    const send = (status: number, body?: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      res.end(body === undefined ? '' : JSON.stringify(body))
    }
    let body: unknown
    try {
      body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : undefined
    } catch {
      return send(400, { statusCode: 400, code: 'VALIDATION', message: 'Bad body' })
    }
    if (url.pathname === '/health') return send(200, { ok: true })

    const site = handleContentRequest(content, method, url.pathname, body)
    if (site) return send(site.status, site.body)

    const product = method === 'GET' && url.pathname.match(/^\/store\/products\/([^/]+)$/)
    if (product) {
      const slug = decodeURIComponent(product[1])
      if (slug === DOWN_SLUG) return req.socket.destroy() // unreachable
      if (slug === BROKEN_SLUG) return send(503, { statusCode: 503, code: 'UNAVAILABLE', message: 'Down for maintenance' })
      if (PRODUCTS[slug]) return send(200, PRODUCTS[slug])
    }

    if (method === 'POST' && url.pathname === '/store/bag/quote') {
      const lines = (body as { lines?: { variantId: string; quantity: number }[] })?.lines ?? []
      const theirs = handleStoreRequest(method, url.pathname, url.searchParams, { lines: lines.filter((l) => !ownVariants.has(l.variantId)) }).body as ReturnType<typeof quoteFor>
      const mine = quoteFor(lines.filter((l) => ownVariants.has(l.variantId)))
      const byId = new Map([...mine.lines, ...theirs.lines].map((l) => [l.variantId, l]))
      const out = lines.map((l) => byId.get(l.variantId)!).filter(Boolean)
      return send(200, { lines: out, subtotal: out.reduce((n, l) => n + l.price * l.quantity, 0) })
    }

    const order = handleOrdersRequest(orders, method, url.pathname, url.searchParams, body)
    if (order) return send(order.status, order.body)

    const reply = handleStoreRequest(method, url.pathname, url.searchParams, body)
    send(reply.status, reply.body)
  })
})

server.listen(port, '127.0.0.1', () => console.log(`mock store API on http://127.0.0.1:${port}`))
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => server.close(() => process.exit(0)))
