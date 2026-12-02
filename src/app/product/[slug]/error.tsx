'use client'

import { ProductUnavailable } from '../../../features/product/ProductStates'

export default function ProductError() {
  return <ProductUnavailable retryHref={typeof window === 'undefined' ? '' : window.location.href} />
}
