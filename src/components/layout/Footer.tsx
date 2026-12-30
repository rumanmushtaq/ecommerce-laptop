import { motion } from 'motion/react'
import { ArrowUp } from 'lucide-react'
import { categories } from '../../data/catalog'
import { scrollToId } from '../../lib/hooks'
import { smooth } from '../../lib/smoothScroll'
import { VelocitySkew } from '../ui/motion'
import { EmailForm } from '../sections/FinalCta'
import { Logo } from '../ui/primitives'
import { useOnHome, useShopCategory } from './Navbar'

// Simple monochrome marks; lucide no longer ships brand icons
const socials = [
  { label: 'Instagram', href: 'https://instagram.com', d: 'M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5Zm5 5.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Zm5.25-1.75a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z' },
  { label: 'X', href: 'https://x.com', d: 'M4 3h4.6l4 5.6L17.4 3H20l-6.2 7.2L21 21h-4.6l-4.4-6.1L6.6 21H4l6.8-7.8L4 3Z' },
  { label: 'YouTube', href: 'https://youtube.com', d: 'M22 8.2a3 3 0 0 0-2.1-2.1C18 5.6 12 5.6 12 5.6s-6 0-7.9.5A3 3 0 0 0 2 8.2 31 31 0 0 0 1.6 12 31 31 0 0 0 2 15.8a3 3 0 0 0 2.1 2.1c1.9.5 7.9.5 7.9.5s6 0 7.9-.5a3 3 0 0 0 2.1-2.1c.4-1.2.4-3.8.4-3.8s0-2.6-.4-3.8ZM10 15.2V8.8l5.2 3.2-5.2 3.2Z' },
  { label: 'TikTok', href: 'https://tiktok.com', d: 'M16.5 2c.3 2.4 1.7 4 4 4.2v3.3a7.6 7.6 0 0 1-4-1.2v6.6A6.1 6.1 0 1 1 10.4 9v3.4a2.8 2.8 0 1 0 2.8 2.8V2h3.3Z' },
]

// Only what checkout really takes today
const payments = ['Cash on delivery']

// Laptop categories read "Gaming laptops"; the rest are already nouns ("Monitors", not "Monitors laptops")
const NOT_LAPTOPS = new Set(['ultrabook', 'desktop', 'monitor', 'accessory'])
const shopLabel = (c: { id: string; title: string }) => (NOT_LAPTOPS.has(c.id) ? c.title : `${c.title} laptops`)

export function Footer() {
  const shop = useShopCategory()
  const home = useOnHome()
  const at = (h: string) => (h.startsWith('#') && !home ? `/${h}` : h)
  const support: [string, string][] = [
    ['Contact us', 'mailto:support@noctis.example'],
    ['Call +1 (800) 555-0199', 'tel:+18005550199'],
    ['Warranty & repairs', '#why'],
    ['Returns', '#why'],
    ['Terms & Conditions', '/terms'],
  ]
  const info: [string, string][] = [
    ['Shipping & delivery', '#why'],
    ['Payment options', '#why'],
    ['Trade-in programme', '#offers'],
    ['Customer reviews', '#reviews'],
  ]

  const col = (title: string, items: React.ReactNode) => (
    <div>
      <p className="eyebrow mb-5">{title}</p>
      <ul className="space-y-3 text-sm pointer-coarse:space-y-0">{items}</ul>
    </div>
  )
  const link = 'text-bone/70 transition-colors hover:text-bone pointer-coarse:inline-flex pointer-coarse:min-h-10 pointer-coarse:items-center'

  return (
    <footer className="relative overflow-hidden border-t border-fg/[0.07] bg-coal/70 pt-20">
      <div className="mx-auto max-w-[1520px] section-pad">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Logo variant="full" />
            <p className="mt-5 max-w-[340px] text-sm leading-relaxed text-mist">
              A boutique for exceptional laptops. Authorised partner of ten makers, with our own warranty, lab and humans on call around the clock.
            </p>
            <div className="mt-7">
              <p className="mb-3 text-sm">Private sale alerts</p>
              <EmailForm compact />
            </div>
            <div className="mt-7 flex gap-2">
              {socials.map((s) => (
                <motion.a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Elite IT Traders on ${s.label}`}
                  whileHover={{ y: -3 }}
                  className="grid h-10 w-10 place-items-center rounded-full border border-fg/10 text-bone/70 transition-colors hover:border-ember hover:text-ember-fg"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
                    <path d={s.d} />
                  </svg>
                </motion.a>
              ))}
            </div>
          </div>
          {col(
            'Shop',
            <>
              {categories.map((c) => (
                <li key={c.id}>
                  <button onClick={() => shop(c.id)} className={link}>
                    {shopLabel(c)}
                  </button>
                </li>
              ))}
              <li>
                <button onClick={() => scrollToId('offers')} className={link}>
                  The Night Sale
                </button>
              </li>
            </>,
          )}
          {col(
            'Support',
            support.map(([l, h]) => (
              <li key={l}>
                <a href={at(h)} className={link}>
                  {l}
                </a>
              </li>
            )),
          )}
          {col(
            'Shopping',
            info.map(([l, h]) => (
              <li key={l}>
                <a href={at(h)} className={link}>
                  {l}
                </a>
              </li>
            )),
          )}
        </div>

        <div className="mt-16 flex flex-col gap-6 border-t border-fg/[0.07] py-8 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2" aria-label="Accepted payment methods" data-testid="footer-payments">
            {payments.map((p) => (
              <span key={p} className="rounded-md border border-fg/10 bg-fg/[0.03] px-2.5 py-1 font-mono text-[10px] tracking-wider text-bone/70">
                {p}
              </span>
            ))}
          </div>
          <div className="flex items-center justify-between gap-6 text-xs text-mist">
            <span>© 2026 Elite IT Traders. Prices in Pakistani rupees (Rs), incl. taxes.</span>
            <button
              onClick={() => (smooth.lenis ? smooth.lenis.scrollTo(0, { duration: 1.8 }) : window.scrollTo({ top: 0, behavior: 'smooth' }))}
              className="group flex shrink-0 items-center gap-2 whitespace-nowrap text-bone/80 hover:text-bone"
              data-cursor="hover"
            >
              Back to top
              <span className="grid h-9 w-9 place-items-center rounded-full border border-fg/15 transition-transform group-hover:-translate-y-1 pointer-coarse:h-10 pointer-coarse:w-10">
                <ArrowUp className="h-4 w-4" />
              </span>
            </button>
          </div>
        </div>
      </div>
      <VelocitySkew max={6}>
        <p aria-hidden className="spot-text -mb-[2vw] select-none text-center whitespace-nowrap text-[10.6vw] font-semibold leading-none max-sm:text-[20vw] max-sm:leading-[0.9] tracking-[-0.05em]">
          <span className="max-sm:block">ELITE IT</span> <span className="max-sm:block">TRADERS</span>
        </p>
      </VelocitySkew>
    </footer>
  )
}
