'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { ContentKey, SiteContentMap } from '../../shared/schemas/content'

// Type-only import above: the schemas (and zod) stay out of the landing bundle; the server already parsed the data.
const SiteContentContext = createContext<SiteContentMap | null>(null)

/** Admin-edited website blocks, fetched once by the root layout (see lib/site-content.ts). */
export function SiteContentProvider({ value, children }: { value: SiteContentMap; children: ReactNode }) {
  return <SiteContentContext.Provider value={value}>{children}</SiteContentContext.Provider>
}

export function useSiteContent<K extends ContentKey>(key: K): SiteContentMap[K] {
  const content = useContext(SiteContentContext)
  if (!content) throw new Error('useSiteContent needs <SiteContentProvider> (the root layout provides it)')
  return content[key]
}
