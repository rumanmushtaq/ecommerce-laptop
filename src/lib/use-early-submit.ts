'use client'

import { useEffect, type RefObject } from 'react'

declare global {
  interface Window {
    /** The last form submitted before React could handle it (see early-submit-script.ts) */
    __earlySubmit?: EventTarget | null
  }
}

/** Submits the form again once React handles it, if the shopper already pressed its button while the page loaded. */
export function useEarlySubmit(form: RefObject<HTMLFormElement | null>): void {
  useEffect(() => {
    // A tick later: the saved bag is read in the provider's effect, which runs after this one
    const timer = setTimeout(() => {
      if (!form.current || window.__earlySubmit !== form.current) return
      window.__earlySubmit = null
      form.current.requestSubmit()
    })
    return () => clearTimeout(timer)
  }, [form])
}
