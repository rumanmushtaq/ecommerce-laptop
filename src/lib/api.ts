import { CSRF_HEADER, type ApiErrorBody } from '@/shared'

/** Every failed API call surfaces as this, built from the API's `{ statusCode, code, message, fields? }` body. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields?: Record<string, string>
  /** Anything else the error body carried (e.g. the fresh `quote` on checkout's OUT_OF_STOCK / PRICE_CHANGED). */
  readonly details: Record<string, unknown>

  constructor(body: ApiErrorBody, details: Record<string, unknown> = {}) {
    super(body.message)
    this.name = 'ApiError'
    this.status = body.statusCode
    this.code = body.code
    this.fields = body.fields
    this.details = details
  }

  /** The API could not be reached or failed on its side (network down, proxy error, 5xx). */
  get unavailable() {
    return this.status === 0 || this.status >= 500
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError

const UNAVAILABLE_MESSAGE = "We can't reach the store right now. Please try again in a moment."

/** A calm, human message for any error, for alerts under forms. */
export function friendlyMessage(e: unknown): string {
  if (!isApiError(e)) return 'Something went wrong. Please try again.'
  if (e.unavailable) return UNAVAILABLE_MESSAGE
  if (e.status === 429) return 'Too many attempts. Please wait a minute, then try again.'
  return e.message || 'Something went wrong. Please try again.'
}

// Auth endpoints whose 401 means "wrong credentials / no session", never "access token expired".
const NO_REFRESH = new Set([
  '/account/login',
  '/account/refresh',
  '/account/logout',
  '/account/forgot-password',
  '/account/reset-password',
  '/account/register',
])

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

let refreshing: Promise<boolean> | null = null
let onSessionLost: (() => void) | null = null

/** Lets the session store hear when a refresh fails, without api.ts importing it. */
export function setSessionLostHandler(fn: (() => void) | null) {
  onSessionLost = fn
}

/** One refresh at a time: every request that hits 401 while a refresh is running waits for that same one. */
function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = fetch('/api/account/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { [CSRF_HEADER]: '1' },
    })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        refreshing = null
      })
  }
  return refreshing
}

async function toApiError(res: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> | null = null
  try {
    body = (await res.json()) as Partial<ApiErrorBody>
  } catch {
    /* not JSON (proxy error page, empty body) */
  }
  if (body && typeof body.code === 'string' && typeof body.message === 'string') {
    const { statusCode, code, message, fields, ...details } = body
    return new ApiError({ statusCode: statusCode ?? res.status, code, message, fields }, details)
  }
  return new ApiError({
    statusCode: res.status,
    code: res.status >= 500 ? 'UNAVAILABLE' : `HTTP_${res.status}`,
    message: res.status >= 500 ? UNAVAILABLE_MESSAGE : 'Something went wrong. Please try again.',
  })
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface ApiFetchOptions {
  method?: Method
  body?: unknown
  signal?: AbortSignal
}

/**
 * Calls the API through the site's own origin (`/api` is rewritten to it). Sends cookies, adds the CSRF header to
 * writes, and on a 401 refreshes the session once (shared by all concurrent calls) before retrying the request once.
 */
export async function apiFetch<T>(path: string, { method = 'GET', body, signal }: ApiFetchOptions = {}): Promise<T> {
  const send = async () => {
    const headers: Record<string, string> = { accept: 'application/json' }
    if (body !== undefined) headers['content-type'] = 'application/json'
    if (MUTATING.has(method)) headers[CSRF_HEADER] = '1'
    try {
      return await fetch(`/api${path}`, {
        method,
        credentials: 'include',
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      })
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e
      throw new ApiError({ statusCode: 0, code: 'NETWORK', message: UNAVAILABLE_MESSAGE })
    }
  }

  let res = await send()
  if (res.status === 401 && !NO_REFRESH.has(path)) {
    if (await refreshSession()) res = await send()
    else onSessionLost?.()
  }
  if (!res.ok) throw await toApiError(res)
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return (text ? JSON.parse(text) : undefined) as T
}
