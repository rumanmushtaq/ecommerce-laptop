'use client'

import { useEffect, useState } from 'react'

/** `#phone=…`: the phone in a tracking link rides in the fragment, which browsers never send to a server. */
export function phoneFragment(phone: string): string {
  return `#${new URLSearchParams({ phone }).toString()}`
}

// Per tab, never sent anywhere: lets Back and refresh reopen an order after the phone left the address bar
const KEY = 'noctis-order-phones'
const keyOf = (number: string) => number.trim().toUpperCase()

function readAll(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

/** Remembers, for this tab only, the phone an order was opened with. */
export function rememberPhone(number: string, phone: string): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ ...readAll(), [keyOf(number)]: phone }))
  } catch {
    // Storage full or blocked: the shopper just types the phone again
  }
}

function recallPhone(number: string): string | null {
  const phone = readAll()[keyOf(number)]
  return typeof phone === 'string' ? phone : null
}

/**
 * The phone for order `number`: from the link (`#phone=…`, or the older `?phone=…` of emails sent before),
 * which is then removed from the address bar so it doesn't sit in history or get shared, else the one this tab
 * already opened the order with. `ready` is false until read, so callers don't flash "enter your phone" first.
 */
export function useLinkPhone(number: string): { phone: string | null; ready: boolean } {
  const [state, setState] = useState<{ phone: string | null; ready: boolean }>({ phone: null, ready: false })
  useEffect(() => {
    const url = new URL(window.location.href)
    const found = new URLSearchParams(url.hash.slice(1)).get('phone') ?? url.searchParams.get('phone')
    if (found) {
      url.hash = ''
      url.searchParams.delete('phone')
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`)
      if (number) rememberPhone(number, found.slice(0, 20))
    }
    setState({ phone: found ? found.slice(0, 20) : number ? recallPhone(number) : null, ready: true })
  }, [number])
  return state
}
