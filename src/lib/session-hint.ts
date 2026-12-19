/**
 * The shopper's session cookies (nc_at / nc_rt) are httpOnly, so page JavaScript can't tell whether anyone is
 * signed in and would have to ask the API on every page (a 401, a refresh, another 401 for every guest).
 * src/proxy.ts mirrors "an nc_rt cookie is present" into this readable cookie, which says nothing more than that.
 */
export const SESSION_HINT_COOKIE = 'nc_session'
export const REFRESH_COOKIE = 'nc_rt'
/** Same lifetime as the refresh token (30 days) */
export const SESSION_HINT_MAX_AGE = 30 * 24 * 60 * 60

/** In the browser: false only when this browser surely has no shopper session. */
export function mayHaveSession(): boolean {
  if (typeof document === 'undefined') return true
  return document.cookie.split(';').some((c) => c.trim().startsWith(`${SESSION_HINT_COOKIE}=`))
}
