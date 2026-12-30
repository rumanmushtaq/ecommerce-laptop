'use client'

import { Check, ChevronDown, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { MagneticButton } from '@/components/ui/primitives'
import { TERMS, TERMS_UPDATED } from './content'

/**
 * All terms in a scrolling modal. Accept unlocks once the reader reaches the end.
 * A native <dialog>: it sits above the glass sign-up card (whose blur would trap a fixed element) and keeps focus and Escape right.
 */
export function TermsDialog({ open, onClose, onAccept }: { open: boolean; onClose: () => void; onAccept: () => void }) {
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const [read, setRead] = useState(false)

  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const room = el.scrollHeight - el.clientHeight
    const progress = room > 0 ? Math.min(1, el.scrollTop / room) : 1
    if (bar.current) bar.current.style.transform = `scaleX(${progress})`
    if (room - el.scrollTop < 24) setRead(true)
  }

  useEffect(() => {
    const el = dialog.current
    if (!open || !el) return
    if (!el.open) el.showModal()
    scroller.current?.scrollTo(0, 0)
    scroller.current?.focus()
    onScroll()
    const overflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = overflow
      el.close()
    }
  }, [open])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-testid="terms-dialog"
      // Escape: let React close it, so `open` never disagrees with the element
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // Clicks inside land on children; only the backdrop hits the dialog itself
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="m-auto max-h-none w-full max-w-[680px] translate-y-6 overflow-hidden rounded-[28px] border border-fg/10 bg-coal text-bone opacity-0 shadow-2xl transition-[opacity,translate] duration-300 supports-[overlay:auto]:transition-[opacity,translate,display,overlay] ease-out-expo transition-discrete backdrop:bg-black/0 backdrop:transition-colors backdrop:duration-300 open:translate-y-0 open:opacity-100 open:backdrop:bg-black/65 starting:open:translate-y-6 starting:open:opacity-0 starting:open:backdrop:bg-black/0 max-sm:mb-0 max-sm:max-w-none max-sm:rounded-b-none motion-reduce:transition-none"
    >
      <div className="flex h-[88dvh] max-h-[760px] flex-col">
        <header className="relative shrink-0 px-5 pb-5 pt-6 sm:px-8 sm:pt-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id={titleId} className="text-[clamp(1.6rem,5vw,2.1rem)] font-medium leading-none tracking-[-0.04em]">
                Terms <span className="font-serif font-normal italic tracking-[-0.01em] text-ember-fg">&amp; Conditions</span>
              </h2>
              <p className="mt-3 text-[13px] text-mist">Updated {TERMS_UPDATED}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-2 -mt-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-mist transition-colors hover:bg-fg/[0.06] hover:text-bone"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          </div>
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-fg/[0.08]">
            <span ref={bar} className="block h-full origin-left bg-[linear-gradient(90deg,#ff7a1a,#ffb020)]" style={{ transform: 'scaleX(0)' }} />
          </span>
        </header>

        <div ref={scroller} onScroll={onScroll} tabIndex={0} role="region" aria-labelledby={titleId} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 outline-none sm:px-8">
          {TERMS.map((s) => (
            <section key={s.id} className="border-t border-fg/[0.07] py-7 first:border-t-0">
              <h3 className="flex items-center gap-3 text-[17px] font-medium tracking-[-0.02em]">
                <s.icon className="h-[18px] w-[18px] shrink-0 text-ember-fg" />
                {s.title}
              </h3>
              <p className="mt-3 text-[15px] leading-snug text-bone">{s.short}</p>
              <ul className="mt-3 space-y-2.5 text-[14px] leading-relaxed text-mist">
                {s.clauses.map((c) => (
                  <li key={c} className="flex gap-3">
                    <span aria-hidden className="mt-[0.65em] h-1 w-1 shrink-0 rounded-full bg-ember" />
                    {c}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-fg/[0.08] px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 sm:py-5">
          <p role="status" className="flex items-center gap-2 text-[13px] leading-snug text-mist">
            {read ? (
              <>
                <Check className="h-4 w-4 shrink-0 text-ok" /> You&apos;ve reached the end
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4 shrink-0 text-ember-fg motion-safe:animate-bounce" /> Scroll to the end to accept
              </>
            )}
          </p>
          <MagneticButton type="button" onClick={onAccept} disabled={!read} className="shrink-0 px-7 disabled:cursor-not-allowed">
            Accept
          </MagneticButton>
        </footer>
      </div>
    </dialog>
  )
}
