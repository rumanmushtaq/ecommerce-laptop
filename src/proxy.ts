import { NextResponse, type NextRequest } from 'next/server'
import { REFRESH_COOKIE, SESSION_HINT_COOKIE, SESSION_HINT_MAX_AGE } from './lib/session-hint'

/**
 * Keeps the readable session hint (lib/session-hint.ts) in step with the httpOnly refresh cookie, so signed-out
 * visitors never send a session request. Only touches the cookie when the two disagree.
 */
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has(REFRESH_COOKIE)
  const hasHint = request.cookies.has(SESSION_HINT_COOKIE)
  if (hasSession === hasHint) return NextResponse.next()
  const res = NextResponse.next()
  if (hasSession) {
    res.cookies.set(SESSION_HINT_COOKIE, '1', {
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: SESSION_HINT_MAX_AGE,
    })
  } else {
    res.cookies.delete(SESSION_HINT_COOKIE)
  }
  return res
}

export const config = {
  // Pages only: skip the API rewrite, Next internals and files with an extension (images, fonts, robots.txt)
  matcher: ['/((?!api/|_next/static|_next/image|.*\\.[\\w]+$).*)'],
}
