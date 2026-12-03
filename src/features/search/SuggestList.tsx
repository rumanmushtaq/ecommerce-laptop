'use client'

import { ArrowUpRight, LayoutGrid, Loader2, Search, Tag } from 'lucide-react'
import { Fragment, useCallback, useState, type KeyboardEvent } from 'react'
import { formatPKR } from '../../shared'
import type { SuggestItem } from './useSuggest'

const GROUP_LABEL: Record<SuggestItem['kind'], string> = { product: 'Products', category: 'Categories', brand: 'Brands' }

/** DOM id of one option, for `aria-activedescendant` on the input. */
export const suggestOptionId = (listId: string, item: SuggestItem) => `${listId}-${item.id}`

function Highlight({ text, query }: { text: string; query: string }) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return <>{text}</>
  const lower = text.toLowerCase()
  let best = -1
  let len = 0
  for (const w of words) {
    const i = lower.indexOf(w)
    if (i !== -1 && (best === -1 || i < best)) {
      best = i
      len = w.length
    }
  }
  if (best === -1) return <>{text}</>
  return (
    <>
      {text.slice(0, best)}
      <mark className="bg-transparent text-ember-fg">{text.slice(best, best + len)}</mark>
      {text.slice(best + len)}
    </>
  )
}

export interface SuggestListProps {
  /** id of the listbox; the input gets `aria-controls={id}` */
  id: string
  items: SuggestItem[]
  /** the text being searched, used to highlight matches and for the "search for" row */
  query: string
  /** index into `items` of the keyboard-highlighted row, -1 for none */
  activeIndex: number
  onActiveIndexChange?: (index: number) => void
  onSelect: (item: SuggestItem) => void
  loading?: boolean
  error?: boolean
  className?: string
}

/**
 * The suggestion popup: grouped rows (products with thumbnail and price, categories, brands) in a
 * `role="listbox"`. It never takes focus: the input keeps it and points at the active row with
 * `aria-activedescendant={suggestOptionId(id, items[activeIndex])}`. Pair it with `useSuggest` and `useSuggestKeys`.
 */
export function SuggestList({ id, items, query, activeIndex, onActiveIndexChange, onSelect, loading, error, className = '' }: SuggestListProps) {
  return (
    <div className={`overflow-hidden rounded-2xl border border-fg/10 bg-graphite/95 shadow-[0_30px_80px_-20px_color-mix(in_srgb,var(--shade)_80%,transparent)] backdrop-blur-xl ${className}`}>
      <ul id={id} role="listbox" aria-label="Search suggestions" className="max-h-[min(70vh,440px)] overflow-y-auto overscroll-contain py-2">
        {items.map((item, i) => {
          const first = i === 0 || items[i - 1].kind !== item.kind
          const active = i === activeIndex
          return (
            <Fragment key={item.id}>
              {first && (
                <li role="presentation" className="px-4 pb-1 pt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-mist">
                  {GROUP_LABEL[item.kind]}
                </li>
              )}
              <li
                id={suggestOptionId(id, item)}
                role="option"
                aria-selected={active}
                data-kind={item.kind}
                // Keep focus in the input: select on mousedown so blur never closes the list first
                onMouseDown={(e) => {
                  e.preventDefault()
                  onSelect(item)
                }}
                onMouseMove={() => !active && onActiveIndexChange?.(i)}
                className={`mx-2 flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-sm transition-colors ${active ? 'bg-fg/[0.08]' : 'hover:bg-fg/[0.04]'}`}
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-fg/[0.05]">
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain p-1" />
                  ) : item.kind === 'brand' ? (
                    <Tag className="h-4 w-4 text-mist" aria-hidden />
                  ) : (
                    <LayoutGrid className="h-4 w-4 text-mist" aria-hidden />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-bone">
                    <Highlight text={item.label} query={query} />
                  </span>
                  {item.detail && <span className="block truncate text-xs text-mist">{item.detail}</span>}
                </span>
                {item.price !== null ? (
                  <span className="shrink-0 font-mono text-xs text-bone/80">{formatPKR(item.price)}</span>
                ) : (
                  <ArrowUpRight className={`h-4 w-4 shrink-0 ${active ? 'text-ember-fg' : 'text-mist/60'}`} aria-hidden />
                )}
              </li>
            </Fragment>
          )
        })}
      </ul>
      {(loading || error || items.length === 0) && (
        <p className="flex items-center gap-2 border-t border-fg/[0.06] px-4 py-3 text-xs text-mist" role="status">
          {loading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Searching…
            </>
          ) : error ? (
            "Suggestions aren't available right now — press Enter to search."
          ) : (
            <>
              <Search className="h-3.5 w-3.5" aria-hidden /> No quick matches — press Enter to search everything.
            </>
          )}
        </p>
      )}
    </div>
  )
}

/**
 * Arrow-key / Enter / Escape handling for an input that owns a `<SuggestList>`.
 *
 *   const keys = useSuggestKeys(items, { onSelect, onSubmit, onClose })
 *   <input onKeyDown={keys.onKeyDown} aria-activedescendant={keys.activeId(listId)} … />
 *
 * Enter picks the highlighted row, or calls `onSubmit` (free-text search) when none is highlighted.
 */
export function useSuggestKeys(
  items: SuggestItem[],
  { onSelect, onSubmit, onClose }: { onSelect: (item: SuggestItem) => void; onSubmit: () => void; onClose: () => void },
) {
  const [activeIndex, setActiveIndex] = useState(-1)
  // Highlight resets whenever a new list arrives (render-time reset instead of an effect)
  const [seen, setSeen] = useState(items)
  if (seen !== items) {
    setSeen(items)
    setActiveIndex(-1)
  }
  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'ArrowDown' && items.length) {
        e.preventDefault()
        setActiveIndex((i) => (i + 1) % items.length)
      } else if (e.key === 'ArrowUp' && items.length) {
        e.preventDefault()
        setActiveIndex((i) => (i <= 0 ? items.length - 1 : i - 1))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        const item = items[activeIndex]
        if (item) onSelect(item)
        else onSubmit()
      } else if (e.key === 'Escape') {
        setActiveIndex(-1)
        onClose()
      }
    },
    [items, activeIndex, onSelect, onSubmit, onClose],
  )
  const activeItem = items[activeIndex]
  return {
    activeIndex,
    setActiveIndex,
    onKeyDown,
    activeId: (listId: string) => (activeItem ? suggestOptionId(listId, activeItem) : undefined),
  }
}
