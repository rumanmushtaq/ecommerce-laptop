'use client'

import { Check, ChevronDown } from 'lucide-react'
import { useId, useState, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from 'react'
import type { ShopFilters } from '../../shared'
import { shopHref } from './url'

/**
 * A real link to a shop URL (crawlable, opens in a new tab with ⌘/Ctrl-click) that, on a plain click,
 * updates the filters in place instead of loading a new page.
 */
export function FilterLink({
  to,
  onNavigate,
  children,
  ...rest
}: { to: ShopFilters; onNavigate: (to: ShopFilters) => void; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  return (
    <a
      href={shopHref(to)}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        onNavigate(to)
      }}
      {...rest}
    >
      {children}
    </a>
  )
}

/** A collapsible sidebar group with a real disclosure button. */
export function FilterSection({ title, children, defaultOpen = true, testId }: { title: string; children: ReactNode; defaultOpen?: boolean; testId?: string }) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <section className="border-b border-fg/[0.07] py-4 last:border-b-0" data-testid={testId}>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-3 text-left text-sm font-medium text-bone pointer-coarse:-my-2.5 pointer-coarse:py-2.5"
        >
          {title}
          <ChevronDown className={`h-4 w-4 text-mist transition-transform duration-300 ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </h3>
      <div id={id} hidden={!open} className="pt-3">
        {children}
      </div>
    </section>
  )
}

/** Checkbox row: label, count on the right. */
export function CheckRow({ label, count, checked, onChange, testId }: { label: ReactNode; count?: number; checked: boolean; onChange: (checked: boolean) => void; testId?: string }) {
  return (
    <label className="group flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 pointer-coarse:py-2.5 text-sm text-bone/85 transition-colors hover:bg-fg/[0.04] hover:text-bone" data-testid={testId}>
      <span className="relative grid h-[18px] w-[18px] shrink-0 place-items-center">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer absolute inset-0 m-0 cursor-pointer appearance-none rounded-[5px] border border-fg/20 bg-fg/[0.03] transition-colors checked:border-ember checked:bg-ember focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember-fg"
        />
        <Check className="pointer-events-none relative h-3 w-3 text-night opacity-0 peer-checked:opacity-100" strokeWidth={3} aria-hidden />
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && <span className="shrink-0 font-mono text-[11px] tabular-nums text-mist">{count}</span>}
    </label>
  )
}

/** On/off switch with a visible label. */
export function Toggle({ label, checked, onChange, detail }: { label: string; checked: boolean; onChange: (on: boolean) => void; detail?: ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-lg px-1.5 py-1.5 text-left text-sm text-bone/85 hover:bg-fg/[0.04] pointer-coarse:py-2"
    >
      <span>
        {label}
        {detail !== undefined && <span className="ml-2 font-mono text-[11px] text-mist">{detail}</span>}
      </span>
      <span aria-hidden className={`relative h-6 w-10 shrink-0 rounded-full border transition-colors ${checked ? 'border-ember bg-ember' : 'border-fg/15 bg-fg/[0.06]'}`}>
        <span className={`absolute top-0.5 h-[18px] w-[18px] rounded-full bg-bone shadow transition-transform duration-300 ${checked ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
      </span>
    </button>
  )
}

/** Small number box used by the price and number-spec ranges. */
export function NumberBox({ label, value, onChange, placeholder, prefix, suffix }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; prefix?: string; suffix?: string }) {
  return (
    <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-fg/10 bg-fg/[0.03] px-2.5 focus-within:border-ember/60 light:focus-within:border-ember-fg">
      <span className="sr-only">{label}</span>
      {prefix && <span aria-hidden className="text-xs text-mist">{prefix}</span>}
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))}
        className="h-10 w-full min-w-0 bg-transparent text-sm tabular-nums text-bone outline-none placeholder:text-mist/50"
      />
      {suffix && <span aria-hidden className="text-xs text-mist">{suffix}</span>}
    </label>
  )
}
