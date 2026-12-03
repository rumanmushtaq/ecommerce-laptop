import { formatPKR } from '../shared/money'
import type { SiteContentMap } from '../shared/schemas/content'

type Shipping = SiteContentMap['shipping']

/**
 * How delivery is priced, for marketing copy. `freeOver` 0 means never free, unless the flat fee itself is 0.
 *   'always' — every order ships free · 'over' — free at or above `freeOver` · 'never' — the flat fee always applies
 */
export function deliveryTerms(s: Shipping): { kind: 'always' } | { kind: 'over'; amount: string } | { kind: 'never'; fee: string } {
  if (s.flatFee === 0) return { kind: 'always' }
  if (s.freeOver > 0) return { kind: 'over', amount: formatPKR(s.freeOver) }
  return { kind: 'never', fee: formatPKR(s.flatFee) }
}
