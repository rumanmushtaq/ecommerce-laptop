'use client'

import { Search, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useId, useRef, useState } from 'react'
import { SuggestList, useSuggest, useSuggestKeys, type SuggestItem } from '../search'
import type { ShopFilters } from '../../shared'
import type { FilterUpdate } from './useShopFilters'

/**
 * Shop search box: suggestions while typing; Enter searches (sets `q`), picking a suggestion opens the
 * product or applies the category/brand right here.
 */
export function ShopSearch({ q, update }: { q?: string; update: (patch: FilterUpdate) => void }) {
  const router = useRouter()
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(q ?? '')
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  // Follow the URL when q changes elsewhere (chip removed, back button)
  const [seenQ, setSeenQ] = useState(q)
  if (seenQ !== q) {
    setSeenQ(q)
    setText(q ?? '')
  }

  const { items, term, isFetching, isError, open } = useSuggest(text, { enabled: focused })
  const show = focused && open && !dismissed

  const close = () => setDismissed(true)
  const submit = () => {
    const next = text.trim()
    update({ q: next || undefined })
    close()
  }
  const select = (item: SuggestItem) => {
    close()
    if (item.kind === 'product') {
      router.push(item.href)
      return
    }
    setText('')
    if (item.kind === 'category') update((f: ShopFilters) => ({ q: undefined, category: item.slug, subcategory: item.subcategory ?? undefined, specs: f.category === item.slug ? f.specs : {} }))
    else update((f: ShopFilters) => ({ q: undefined, brands: [...new Set([...f.brands, item.slug])] }))
    input.current?.blur()
  }
  const keys = useSuggestKeys(items, { onSelect: select, onSubmit: submit, onClose: close })

  return (
    <div className="relative w-full" role="search">
      <div className="flex h-11 items-center gap-2 rounded-full border border-fg/10 bg-fg/[0.04] pl-4 pr-1.5 transition-colors focus-within:border-ember/60 light:focus-within:border-ember-fg focus-within:bg-fg/[0.06]">
        <Search className="h-4 w-4 shrink-0 text-mist" aria-hidden />
        <input
          ref={input}
          type="search"
          role="combobox"
          aria-label="Search products"
          aria-autocomplete="list"
          aria-expanded={show}
          aria-controls={listId}
          aria-activedescendant={show ? keys.activeId(listId) : undefined}
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Search laptops, brands, specs…"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setDismissed(false)
          }}
          onFocus={() => {
            setFocused(true)
            setDismissed(false)
          }}
          onBlur={() => setFocused(false)}
          onKeyDown={keys.onKeyDown}
          className="h-full w-full min-w-0 bg-transparent text-sm text-bone outline-none placeholder:text-mist/60 [&::-webkit-search-cancel-button]:hidden"
        />
        {text && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setText('')
              if (q) update({ q: undefined })
              input.current?.focus()
            }}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-mist hover:bg-fg/10 hover:text-bone"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
      {show && (
        <SuggestList
          id={listId}
          items={items}
          query={term}
          activeIndex={keys.activeIndex}
          onActiveIndexChange={keys.setActiveIndex}
          onSelect={select}
          loading={isFetching && items.length === 0}
          error={isError}
          className="absolute inset-x-0 top-[calc(100%+8px)] z-40"
        />
      )}
    </div>
  )
}
