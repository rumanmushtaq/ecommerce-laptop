'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { useMe, useSessionCustomer } from '@/lib/session'

/** Account pages: signed-out visitors go to sign in and come back to `next` afterwards. */
export function useRequireShopper(next: string) {
  const router = useRouter()
  const me = useMe()
  const session = useSessionCustomer()
  useEffect(() => {
    if (session.status === 'signedOut') router.replace(`/account/login?next=${encodeURIComponent(next)}`)
  }, [session.status, router, next])
  return { ...session, me }
}
