import type { Metadata } from 'next'
import { AccountOrdersPage } from '../../../features/orders/AccountOrdersPage'

export const metadata: Metadata = { title: 'My orders' }

export default function OrdersPage() {
  return <AccountOrdersPage />
}
