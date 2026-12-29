'use client'

import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Logo } from '../ui/primitives'

/** Shared frame for every /account page: slim header, warm backdrop, centred content. */
export function AccountChrome({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-[100svh] flex-col overflow-x-clip">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_78%_18%,rgba(255,122,26,0.14),transparent_62%),radial-gradient(ellipse_60%_50%_at_8%_92%,rgba(245,158,11,0.07),transparent_60%),radial-gradient(ellipse_50%_40%_at_30%_10%,rgba(201,201,207,0.06),transparent_60%)]" />
        <span className="fade-in absolute inset-x-0 bottom-[-4vw] select-none text-center text-[24vw] font-semibold leading-none tracking-[-0.06em] text-transparent bg-gradient-to-b from-ember/[0.10] via-fg/[0.03] to-transparent bg-clip-text">
          ELITE
        </span>
      </div>
      <header className="mx-auto flex h-20 w-full max-w-[1520px] items-center justify-between section-pad">
        <Link href="/" aria-label="Elite IT Traders home" data-cursor="hover" className="flex h-10 min-w-10 items-center">
          <Logo />
        </Link>
        <Link
          href="/"
          data-cursor="hover"
          className="group inline-flex h-10 items-center gap-2 rounded-full border border-fg/10 px-4 text-sm text-bone/80 transition-colors hover:border-fg/20 hover:text-bone"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
          <span className="max-[359px]:hidden">Back to store</span>
        </Link>
      </header>
      <main className="flex flex-1 items-center section-pad pb-16 pt-6 sm:pt-10">{children}</main>
    </div>
  )
}
