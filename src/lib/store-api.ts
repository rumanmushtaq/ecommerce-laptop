import { ApiError } from './api'
import type { ApiErrorBody } from '@/shared'

/** API base for server components (the browser goes through the /api rewrite instead). */
const SERVER_API = (process.env.API_URL ?? 'http://127.0.0.1:4000').replace(/\/+$/, '')

/**
 * GET a public storefront endpoint from a server component or route handler.
 * Cached by Next for `revalidate` seconds and tagged `store` so it can be revalidated together.
 * Throws ApiError (status 0 when the API can't be reached) so pages can show a calm fallback.
 */
export async function storeGet<T>(path: string, revalidate = 60): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${SERVER_API}${path}`, { next: { revalidate, tags: ['store'] }, headers: { accept: 'application/json' } })
  } catch {
    throw new ApiError({ statusCode: 0, code: 'NETWORK', message: 'The store is taking a short break. Please try again in a moment.' })
  }
  const body = (await res.json().catch(() => null)) as unknown
  if (!res.ok) {
    const err = (body ?? {}) as Partial<ApiErrorBody>
    throw new ApiError({ statusCode: res.status, code: err.code ?? 'HTTP_ERROR', message: err.message ?? res.statusText })
  }
  return body as T
}
