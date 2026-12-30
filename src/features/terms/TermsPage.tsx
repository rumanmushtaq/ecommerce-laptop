'use client'

import { Banknote, CalendarDays, Clock3, RotateCcw, ShieldCheck, Truck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { RETURN_WINDOW_DAYS } from '@/shared'
import { TERMS, TERMS_UPDATED } from './content'

const glance = [
  { icon: Banknote, value: 'Cash', label: 'paid on delivery' },
  { icon: Truck, value: '2–4 days', label: 'usual delivery time' },
  { icon: RotateCcw, value: `${RETURN_WINDOW_DAYS} days`, label: 'to return an item' },
  { icon: ShieldCheck, value: '2 years', label: 'store warranty' },
]

/** The section being read: the last one whose top has passed the upper third of the screen. */
function useActiveSection() {
  const [active, setActive] = useState(TERMS[0].id)
  useEffect(() => {
    const onScroll = () => {
      const line = window.innerHeight / 3
      const passed = TERMS.filter((s) => (document.getElementById(s.id)?.getBoundingClientRect().top ?? Infinity) <= line)
      // The last section is too short to reach the line, so the end of the list counts as reading it
      const last = document.getElementById(TERMS[TERMS.length - 1].id)?.getBoundingClientRect()
      setActive(last && last.bottom <= window.innerHeight ? TERMS[TERMS.length - 1].id : (passed.at(-1) ?? TERMS[0]).id)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return active
}

export function TermsPage() {
  const active = useActiveSection()

  return (
    <div className="relative isolate">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[760px] bg-[radial-gradient(ellipse_60%_60%_at_82%_10%,rgba(255,122,26,0.16),transparent_65%),radial-gradient(ellipse_45%_50%_at_10%_30%,rgba(245,158,11,0.07),transparent_65%)]"
      />
      <div className="mx-auto max-w-[1280px] section-pad pb-28 pt-36">
        <header className="rise-in">
          <p className="eyebrow mb-5 flex items-center gap-3">
            <span className="h-px w-8 bg-ember" />
            Terms &amp; Conditions
          </p>
          <h1 className="max-w-4xl text-[clamp(2.6rem,7vw,5.6rem)] font-medium leading-[0.96] tracking-[-0.05em]">
            The fine print, <br />
            <span className="font-serif font-normal italic tracking-[-0.01em] text-ember-fg">in plain words.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-mist sm:text-lg">
            What you can expect from us, and what we ask from you. Each part starts with the short version.
          </p>
          <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-mist">
            <li className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-ember-fg" /> Updated {TERMS_UPDATED}
            </li>
            <li className="flex items-center gap-2">
              <Clock3 className="h-4 w-4 text-ember-fg" /> 4 minute read
            </li>
          </ul>
        </header>

        <ul className="rise-in mt-12 grid grid-cols-2 gap-3 lg:grid-cols-4" style={{ animationDelay: '0.1s' }} aria-label="At a glance">
          {glance.map((g) => (
            <li key={g.label} className="glass rounded-[24px] p-5 sm:p-6">
              <g.icon className="h-5 w-5 text-ember-fg" />
              <p className="mt-6 text-[clamp(1.35rem,2.6vw,2rem)] font-medium leading-none tracking-[-0.04em]">{g.value}</p>
              <p className="mt-2 text-[13px] text-mist">{g.label}</p>
            </li>
          ))}
        </ul>

        <div className="mt-16 grid gap-12 lg:mt-24 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-20">
          <nav aria-label="Terms sections" className="hidden self-start lg:sticky lg:top-28 lg:block">
            <ol className="border-l border-fg/10">
              {TERMS.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    // Jump, not glide: the announcement bar folding away cancels a smooth scroll that starts at the top
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey) return
                      e.preventDefault()
                      window.history.replaceState(null, '', `#${s.id}`)
                      document.getElementById(s.id)?.scrollIntoView({ behavior: 'instant' })
                    }}
                    aria-current={active === s.id ? 'location' : undefined}
                    className={`-ml-px block border-l-2 py-2 pl-5 text-sm transition-colors duration-300 ${
                      active === s.id ? 'border-ember font-medium text-bone' : 'border-transparent text-mist hover:text-bone'
                    }`}
                  >
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div>
            {TERMS.map((s, i) => (
              <section
                key={s.id}
                id={s.id}
                aria-labelledby={`${s.id}-title`}
                className="scroll-mt-24 border-t border-fg/[0.08] py-10 first:border-t-0 first:pt-0 sm:py-14 sm:first:pt-0"
              >
                <div className="flex items-center gap-4">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-fg/10 bg-gradient-to-br from-graphite to-ink text-ember-fg">
                    <s.icon className="h-5 w-5" />
                  </span>
                  <h2 id={`${s.id}-title`} className="text-[clamp(1.5rem,3vw,2.1rem)] font-medium leading-tight tracking-[-0.035em]">
                    {s.title}
                  </h2>
                  <span aria-hidden className="ml-auto font-serif text-[2.6rem] italic leading-none text-fg/15 max-sm:hidden">
                    {i + 1}
                  </span>
                </div>
                <p className="mt-6 rounded-2xl bg-ember/[0.09] px-5 py-4 text-[17px] leading-snug text-bone">{s.short}</p>
                <ul className="mt-6 max-w-[68ch] space-y-4 text-[15px] leading-relaxed text-mist">
                  {s.clauses.map((c) => (
                    <li key={c} className="flex gap-4">
                      <span aria-hidden className="mt-[0.7em] h-1.5 w-1.5 shrink-0 rounded-full bg-ember" />
                      {c}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
