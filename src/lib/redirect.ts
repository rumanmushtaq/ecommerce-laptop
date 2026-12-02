const BASE = 'http://noctis.invalid'

/**
 * Where to send a shopper after signing in. Only same-site paths are honoured: anything absolute,
 * protocol-relative (`//evil.com`), backslashed or pointing back at the auth pages falls back to `/account`.
 */
export function safeNext(raw: string | string[] | null | undefined, fallback = '/account'): string {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback
  try {
    const url = new URL(value, BASE)
    if (url.origin !== BASE) return fallback
    if (/^\/account\/(login|register|forgot-password|reset-password)\b/.test(url.pathname)) return fallback
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return fallback
  }
}
