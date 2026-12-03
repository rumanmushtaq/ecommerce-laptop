import { timingSafeEqual } from 'node:crypto'
import { revalidateTag } from 'next/cache'

/**
 * On-demand refresh for the API's content editor: POST { tag?: string } with header `x-revalidate-secret`.
 * Expires the tag at once (the next visitor gets fresh data). Route handlers run before the /api fallback rewrite,
 * so this answers here instead of being proxied to the backend.
 */
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET
  // No secret configured: the hook is off, behave as if the route did not exist
  if (!secret) return Response.json({ statusCode: 404, code: 'NOT_FOUND', message: 'Not found' }, { status: 404 })

  const given = Buffer.from(req.headers.get('x-revalidate-secret') ?? '')
  const expected = Buffer.from(secret)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ statusCode: 401, code: 'UNAUTHORIZED', message: 'Bad revalidate secret' }, { status: 401 })
  }

  const body = (await req.json().catch(() => null)) as { tag?: unknown } | null
  const tag = typeof body?.tag === 'string' && body.tag.trim() ? body.tag.trim() : 'store'
  revalidateTag(tag, { expire: 0 })
  return Response.json({ revalidated: true, tag, now: Date.now() })
}
