'use client'

import { Loader2, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Mobile filter sheet: a modal dialog that traps focus, closes on Escape or backdrop tap,
 * locks page scroll and gives focus back to the button that opened it.
 */
export function FilterDrawer({
  open,
  onClose,
  total,
  loading,
  onClearAll,
  canClear,
  children,
}: {
  open: boolean
  onClose: () => void
  total: number | null
  loading: boolean
  onClearAll: () => void
  canClear: boolean
  children: ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  // Latest onClose without re-running the open/close effect (which moves focus) on every render
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    const html = document.documentElement
    const prevOverflow = html.style.overflow
    html.style.overflow = 'hidden'
    closeBtn.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab' || !panel.current) return
      const focusable = [...panel.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select, [tabindex]:not([tabindex="-1"])')].filter(
        (el) => el.offsetParent !== null,
      )
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      html.style.overflow = prevOverflow
      opener?.focus?.()
    }
  }, [open])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-[70] lg:hidden">
      <div aria-hidden className="fade-in absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="filter-drawer-title"
        className="rise-in absolute inset-y-0 left-0 flex w-full max-w-[420px] flex-col border-r border-white/10 bg-coal"
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.07] px-5">
          <h2 id="filter-drawer-title" className="text-base font-medium">
            Filters
          </h2>
          <button ref={closeBtn} type="button" onClick={onClose} aria-label="Close filters" className="grid h-10 w-10 place-items-center rounded-full border border-white/10 hover:bg-white/10">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5">{children}</div>
        <div className="flex shrink-0 items-center gap-3 border-t border-white/[0.07] p-4">
          <button type="button" onClick={onClearAll} disabled={!canClear} className="h-12 rounded-full px-4 text-sm text-mist hover:text-bone disabled:opacity-40">
            Clear all
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[linear-gradient(110deg,#ff7a1a,#ffb020_55%,#ff4d1f)] text-sm font-medium text-ink"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {total === null ? 'Show results' : `Show ${total.toLocaleString('en-US')} ${total === 1 ? 'result' : 'results'}`}
          </button>
        </div>
      </div>
    </div>
  )
}
