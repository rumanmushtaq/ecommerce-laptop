import type { Metadata } from 'next'
import { AccountOrderView } from '../../../../features/orders/AccountOrderView'

type Props = { params: Promise<{ number: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number } = await params
  return { title: `Order ${decodeURIComponent(number).toUpperCase().slice(0, 20)}` }
}

export default async function AccountOrderPage({ params }: Props) {
  const { number } = await params
  return <AccountOrderView number={decodeURIComponent(number).toUpperCase().slice(0, 20)} />
}
