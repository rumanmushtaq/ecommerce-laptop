'use client'

import { ArrowLeft, PackageOpen } from 'lucide-react'
import Link from 'next/link'
import { Accent } from '@/components/account/AuthScreen'
import { MyOrdersList } from './MyOrdersList'
import { Panel } from './ui'
import { useRequireShopper } from './useSignedIn'

/** /account/orders — every order of the signed-in shopper. */
export function AccountOrdersPage() {
  const { status } = useRequireShopper('/account/orders')
  return (
    <div className="mx-auto w-full max-w-[900px]">
      <Link href="/account" className="mb-6 inline-flex items-center gap-2 text-sm text-mist hover:text-bone pointer-coarse:min-h-10">
        <ArrowLeft className="h-4 w-4" /> My account
      </Link>
      <h1 className="mb-8 text-[clamp(2.2rem,5vw,3.4rem)] font-medium leading-[1] tracking-[-0.045em]">
        My <Accent>orders.</Accent>
      </h1>
      <Panel title="All orders" icon={<PackageOpen className="h-[18px] w-[18px]" />}>
        {status === 'signedIn' ? <MyOrdersList /> : <div className="h-40 animate-pulse rounded-2xl bg-fg/[0.04]" aria-busy="true" />}
      </Panel>
    </div>
  )
}
