import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { AccountChrome } from '../../components/account/AccountChrome'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <AccountChrome>{children}</AccountChrome>
}
