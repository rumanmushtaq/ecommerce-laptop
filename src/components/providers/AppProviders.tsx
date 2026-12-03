'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import type { SiteContentMap } from '../../shared/schemas/content'
import { useThemeSync } from '../../lib/theme'
import { SiteContentProvider } from './SiteContent'

export function AppProviders({ content, children }: { content: SiteContentMap; children: ReactNode }) {
  useThemeSync()
  // One client per browser tab (and per server render), never shared between visitors
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, refetchOnWindowFocus: false },
          mutations: { retry: false },
        },
      }),
  )
  return (
    <QueryClientProvider client={client}>
      <SiteContentProvider value={content}>{children}</SiteContentProvider>
    </QueryClientProvider>
  )
}
