import type { Metadata } from 'next'
import { StoreShell } from '../../components/layout/StoreShell'
import { TermsPage } from '../../features/terms/TermsPage'

export const metadata: Metadata = {
  title: 'Terms & Conditions',
  description: 'The terms for shopping with Elite IT Traders: accounts, orders, cash on delivery, delivery, returns and warranty, in plain words.',
  alternates: { canonical: '/terms' },
}

export default function Terms() {
  return (
    <StoreShell>
      <TermsPage />
    </StoreShell>
  )
}
