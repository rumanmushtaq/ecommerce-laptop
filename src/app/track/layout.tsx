import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { StoreShell } from '../../components/layout/StoreShell'

export const metadata: Metadata = {
  title: 'Track your order',
  description: 'Follow your Elite IT Traders order from our warehouse to your door with your order number and mobile number.',
  robots: { index: false, follow: true },
}

export default function TrackLayout({ children }: { children: ReactNode }) {
  return <StoreShell>{children}</StoreShell>
}
