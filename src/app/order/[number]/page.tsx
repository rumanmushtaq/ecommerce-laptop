import { OrderConfirmation } from '../../../features/checkout/OrderConfirmation'

type Props = { params: Promise<{ number: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function OrderPage({ params, searchParams }: Props) {
  const [{ number }, sp] = await Promise.all([params, searchParams])
  const phone = typeof sp.phone === 'string' ? sp.phone.slice(0, 20) : null
  return <OrderConfirmation number={decodeURIComponent(number).toUpperCase().slice(0, 20)} phone={phone} />
}
