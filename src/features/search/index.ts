/**
 * Storefront search suggestions, shared by the shop page and the navbar search palette.
 *
 *   const [text, setText] = useState('')
 *   const { items, term, isFetching, isError, open } = useSuggest(text)
 *   const keys = useSuggestKeys(items, { onSelect: (i) => router.push(i.href), onSubmit: () => router.push(`/shop?q=…`), onClose })
 *   <input role="combobox" aria-controls="s" aria-expanded={open} aria-activedescendant={keys.activeId('s')} onKeyDown={keys.onKeyDown} />
 *   {open && <SuggestList id="s" items={items} query={term} activeIndex={keys.activeIndex} onActiveIndexChange={keys.setActiveIndex} onSelect={…} loading={isFetching} error={isError} />}
 *
 * Every item carries an `href` (/product/<slug>, /shop/<category>[/<sub>], /shop?brand=<slug>).
 */
export { useSuggest, flattenSuggestions, suggestKey, SUGGEST_MIN_CHARS, type SuggestItem } from './useSuggest'
export { SuggestList, useSuggestKeys, suggestOptionId, type SuggestListProps } from './SuggestList'
export { useDebouncedValue } from './useDebouncedValue'
