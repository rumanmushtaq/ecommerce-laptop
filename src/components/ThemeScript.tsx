'use client'

import { THEME_SCRIPT } from '../lib/theme-script'

/**
 * The theme script, run by the browser from the server HTML before first paint. When React renders the root
 * layout in the browser (the not-found page does), a client-made <script> never runs and React warns about it,
 * so there it is an inert data block: the theme was already applied by the copy in the HTML.
 */
export function ThemeScript() {
  return (
    <script
      type={typeof window === 'undefined' ? undefined : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
    />
  )
}
