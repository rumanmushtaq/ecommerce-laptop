import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono, Instrument_Serif } from 'next/font/google'
import './globals.css'
import { AppProviders } from '../components/providers/AppProviders'
import { getSiteContent } from '../lib/site-content'
import { THEME_COLOR, THEME_SCRIPT } from '../lib/theme-script'
import { EARLY_SUBMIT_SCRIPT } from '../lib/early-submit-script'
import { InlineScript } from '../components/InlineScript'
import { SITE_URL } from '../lib/site-url'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', display: 'swap' })
const instrument = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-instrument', display: 'swap' })

export const metadata: Metadata = {
  // Absolute base for canonical and Open Graph URLs (set NEXT_PUBLIC_SITE_URL per environment)
  metadataBase: new URL(SITE_URL),
  title: { default: 'Elite IT Traders — Premium Laptops, PCs & Displays', template: '%s — Elite IT Traders' },
  description: 'Elite IT Traders — premium laptops, desktop PCs and monitors for creators, gamers and professionals. Genuine warranty, delivered in 48 hours.',
  openGraph: { siteName: 'Elite IT Traders', type: 'website' },
}

// theme-color is rendered in <head> below so the theme script can set it per theme before paint
export const viewport: Viewport = {
  colorScheme: 'dark light',
}

// Site content (announcement, hero, deal, reviews, delivery fees) is admin-edited: re-read at most every 60 s, or at once
// through POST /api/revalidate. Pages stay statically rendered (ISR) — this never makes them per-request.
export const revalidate = 60

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const content = await getSiteContent()
  return (
    // The head script sets data-theme + color-scheme on <html> before hydration: React must not "fix" them back
    <html lang="en" className={`${geist.variable} ${geistMono.variable} ${instrument.variable}`} suppressHydrationWarning>
      <head>
        <meta name="theme-color" content={THEME_COLOR.dark} suppressHydrationWarning />
        <InlineScript code={THEME_SCRIPT} />
        <InlineScript code={EARLY_SUBMIT_SCRIPT} />
      </head>
      <body>
        <AppProviders content={content}>{children}</AppProviders>
      </body>
    </html>
  )
}
