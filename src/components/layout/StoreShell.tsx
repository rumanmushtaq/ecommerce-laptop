'use client'

import { MotionConfig } from 'motion/react'
import type { ReactNode } from 'react'
import { StoreProvider } from '../../lib/store'
import { Footer } from './Footer'
import { Navbar } from './Navbar'
import { BagDrawer, MobileMenu, SearchOverlay, Toasts } from './Overlays'
import { QuickView } from './QuickView'

/**
 * Site frame for storefront pages outside the landing page (/product, /shop…): the same navbar, bag drawer, wishlist,
 * search palette, mobile menu and toasts as the landing page, without its scroll-driven 3D and motion.
 */
export function StoreShell({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <StoreProvider>
        <Navbar />
        <main className="relative min-h-[100svh] overflow-x-clip">{children}</main>
        <Footer />
        <BagDrawer />
        <SearchOverlay />
        <QuickView />
        <MobileMenu />
        <Toasts />
      </StoreProvider>
    </MotionConfig>
  )
}
