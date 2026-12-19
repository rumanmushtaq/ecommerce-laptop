import { OrderConfirmation } from '../../../features/checkout/OrderConfirmation'

type Props = { params: Promise<{ number: string }> }

/** /order/NX-…#phone=…: the phone stays in the #fragment and is read in the browser (see useLinkPhone). */
export default async function OrderPage({ params }: Props) {
  const { number } = await params
  return <OrderConfirmation number={decodeURIComponent(number).toUpperCase().slice(0, 20)} />
}
