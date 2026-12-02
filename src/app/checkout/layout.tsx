import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { StoreShell } from '../../components/layout/StoreShell'

export const metadata: Metadata = { title: 'Checkout', robots: { index: false, follow: false } }

export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return <StoreShell>{children}</StoreShell>
}
