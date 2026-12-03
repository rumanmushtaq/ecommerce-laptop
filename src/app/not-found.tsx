import { ArrowLeft, Compass } from 'lucide-react'
import Link from 'next/link'
import { StoreShell } from '../components/layout/StoreShell'
import { ghost, Panel, primary } from '../features/product/ProductStates'

/** Site-wide 404: same frame as the store, so it follows the theme like every other page. */
export default function NotFound() {
  return (
    <StoreShell>
      <Panel icon={<Compass className="h-6 w-6" />} title="This page took a wrong turn" body="The link may be old or mistyped. The store, your bag and your orders are all still here." testId="page-not-found">
        <Link href="/shop" className={primary}>
          Browse the store
        </Link>
        <Link href="/" className={ghost}>
          <ArrowLeft className="h-4 w-4" /> Back home
        </Link>
      </Panel>
    </StoreShell>
  )
}
