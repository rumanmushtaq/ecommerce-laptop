import { PackageCheck, ShieldCheck, Zap } from 'lucide-react'
import type { ReactNode } from 'react'

const perks = [
  { icon: PackageCheck, title: 'Every order, one place', body: 'Track deliveries and find invoices in seconds.' },
  { icon: Zap, title: 'Faster checkout', body: 'Your details are ready the next time you shop.' },
  { icon: ShieldCheck, title: 'Warranty on file', body: 'Claims and repairs without digging for receipts.' },
]

/** Serif italic ember accent word, like the landing page headlines. */
export function Accent({ children }: { children: ReactNode }) {
  return <span className="font-serif font-normal italic tracking-[-0.01em] text-ember-fg">{children}</span>
}

/**
 * Two-column auth layout: brand story on the left (desktop only), glass card with the form on the right.
 * Entrance animations are CSS so the card is visible before JavaScript loads.
 */
export function AuthScreen({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}: {
  eyebrow: string
  title: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="mx-auto grid w-full max-w-[1180px] items-center gap-14 lg:grid-cols-[1.05fr_1fr] xl:gap-24">
      <aside className="hidden lg:block" aria-hidden>
        <p className="eyebrow rise-in mb-6 flex items-center gap-3" style={{ animationDelay: '0.05s' }}>
          <span className="h-px w-8 bg-ember" />
          Elite IT Traders account
        </p>
        <p className="rise-in text-[clamp(2.8rem,4.6vw,4.4rem)] font-medium leading-[0.98] tracking-[-0.045em]" style={{ animationDelay: '0.12s' }}>
          Your machines,
          <br />
          <Accent>all in one place.</Accent>
        </p>
        <ul className="mt-12 space-y-6">
          {perks.map((p, i) => (
            <li key={p.title} className="rise-in flex gap-4" style={{ animationDelay: `${0.25 + i * 0.08}s` }}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-fg/10 bg-gradient-to-br from-graphite to-ink text-ember-fg">
                <p.icon className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-[15px] font-medium text-bone">{p.title}</span>
                <span className="mt-0.5 block text-sm text-mist">{p.body}</span>
              </span>
            </li>
          ))}
        </ul>
      </aside>

      <section
        className="glass rise-in relative mx-auto w-full max-w-[480px] overflow-hidden rounded-[28px] p-6 shadow-[0_40px_120px_-40px_color-mix(in_srgb,var(--shade)_95%,transparent)] sm:p-9 lg:mx-0 lg:justify-self-end"
        style={{ animationDelay: '0.08s' }}
      >
        {/* ember glow bleeding in from the top corner */}
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-56 w-56 rounded-full bg-ember/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-ember/60 to-transparent" />
        <div className="relative">
          <p className="eyebrow mb-4 flex items-center gap-3">
            <span className="h-px w-6 bg-ember" />
            {eyebrow}
          </p>
          <h1 className="text-[clamp(2rem,6vw,2.7rem)] font-medium leading-[1.02] tracking-[-0.04em]">{title}</h1>
          {subtitle && <p className="mt-3 text-[15px] leading-relaxed text-mist">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-7 border-t border-fg/[0.07] pt-6 text-center text-sm text-mist">{footer}</div>}
        </div>
      </section>
    </div>
  )
}
