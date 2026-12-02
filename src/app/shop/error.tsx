'use client'

import { ErrorState } from '../../features/shop/ShopStates'

/** Last-resort boundary: the shop page itself failed to render. */
export default function ShopError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto w-full max-w-[1520px] section-pad py-16">
      <ErrorState onRetry={reset} retrying={false} />
    </div>
  )
}
