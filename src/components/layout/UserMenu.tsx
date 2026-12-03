'use client'

import { AnimatePresence, motion } from 'motion/react'
import { LogOut, User, UserRound } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { firstName, useLogout, useMe, useSessionCustomer } from '../../lib/session'
import { EASE } from '../ui/primitives'

const iconButton =
  'relative grid h-9 w-9 place-items-center rounded-full text-bone/80 transition-colors hover:bg-fg/8 hover:text-bone sm:h-10 sm:w-10'

/**
 * Account entry in the navbar. Renders a plain "Sign in" link straight away (no waiting on the API),
 * and turns into a small menu once /account/me says the shopper is signed in.
 */
export function UserMenu() {
  useMe()
  const { customer, status } = useSessionCustomer()
  const logout = useLogout()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (status !== 'signedIn' || !customer) {
    return (
      <Link href="/account/login" aria-label="Sign in" data-cursor="hover" className={iconButton} data-testid="nav-account">
        <User className="h-[18px] w-[18px]" />
      </Link>
    )
  }

  const name = firstName(customer)
  return (
    <div ref={ref} className="relative">
      <motion.button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Account menu for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        data-cursor="hover"
        data-testid="nav-account"
        whileHover={{ y: -1 }}
        className={`${iconButton} ${open ? 'bg-fg/8 text-bone' : ''}`}
      >
        <User className="h-[18px] w-[18px]" />
        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-ember ring-2 ring-ink" aria-hidden />
      </motion.button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label="Account"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="absolute right-0 top-[calc(100%+10px)] z-10 w-56 origin-top-right rounded-2xl border border-fg/[0.08] bg-ink/95 p-1.5 shadow-[0_30px_80px_-20px_color-mix(in_srgb,var(--shade)_95%,transparent)] backdrop-blur-xl"
          >
            <div className="px-3 pb-2.5 pt-2">
              <p className="eyebrow !text-[10px]">Signed in</p>
              <p className="mt-1 truncate font-serif text-xl italic text-bone" data-testid="nav-first-name">
                {name}
              </p>
            </div>
            <div className="mx-2 mb-1 h-px bg-fg/[0.07]" />
            <Link
              href="/account"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-bone/85 transition-colors hover:bg-fg/[0.06] hover:text-bone"
            >
              <UserRound className="h-4 w-4 text-mist" /> My account
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => logout.mutate(undefined, { onSettled: () => setOpen(false) })}
              disabled={logout.isPending}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm text-bone/85 transition-colors hover:bg-fg/[0.06] hover:text-bone disabled:opacity-60"
            >
              <LogOut className="h-4 w-4 text-mist" /> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
