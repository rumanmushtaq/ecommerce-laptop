'use client'

import { createContext, useCallback, useContext, useEffect, useReducer, useRef, type ReactNode } from 'react'
import { type Category, type Product } from '../data/catalog'
import { rehydrateBag } from '../features/bag/store'

type Panel = 'cart' | 'wishlist' | 'search' | 'menu' | 'quick' | null
export type Filter = Category | 'all'

interface Toast {
  id: number
  title: string
  body: string
  image?: string
}

interface State {
  wishlist: string[]
  panel: Panel
  filter: Filter
  toasts: Toast[]
  /** Product shown in the 3D Quick View */
  quickId: string | null
}

type Action =
  | { type: 'toggleWish'; id: string }
  | { type: 'panel'; panel: Panel }
  | { type: 'quick'; id: string }
  | { type: 'filter'; filter: Filter }
  | { type: 'toast'; toast: Toast }
  | { type: 'dismiss'; id: number }
  | { type: 'hydrate'; saved: Pick<State, 'wishlist'> }

const STORAGE_KEY = 'noctis-wishlist-v1'
/** The old landing-page bag kept static catalog ids that can't be priced; only its wishlist is carried over. */
const LEGACY_KEY = 'noctis-bag-v1'

function load(): Pick<State, 'wishlist'> {
  try {
    const legacy = localStorage.getItem(LEGACY_KEY)
    if (legacy) {
      localStorage.removeItem(LEGACY_KEY)
      const old = JSON.parse(legacy) as { wishlist?: unknown }
      const wishlist = Array.isArray(old.wishlist) ? old.wishlist.filter((x): x is string => typeof x === 'string') : []
      if (!localStorage.getItem(STORAGE_KEY)) return { wishlist }
    }
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const saved = JSON.parse(raw) as { wishlist?: unknown }
      if (Array.isArray(saved.wishlist)) return { wishlist: saved.wishlist.filter((x): x is string => typeof x === 'string') }
    }
  } catch {
    /* storage unavailable or corrupt: start empty */
  }
  return { wishlist: [] }
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'toggleWish':
      return {
        ...state,
        wishlist: state.wishlist.includes(action.id)
          ? state.wishlist.filter((x) => x !== action.id)
          : [...state.wishlist, action.id],
      }
    case 'panel':
      return { ...state, panel: action.panel }
    case 'quick':
      return { ...state, panel: 'quick', quickId: action.id }
    case 'filter':
      return { ...state, filter: action.filter }
    case 'toast':
      return { ...state, toasts: [...state.toasts.slice(-2), action.toast] }
    case 'hydrate':
      return { ...state, ...action.saved }
    case 'dismiss':
      return { ...state, toasts: state.toasts.filter((t) => t.id !== action.id) }
  }
}

function useStoreValue() {
  const [state, dispatch] = useReducer(reducer, undefined, () => ({
    wishlist: [] as string[],
    panel: null,
    quickId: null,
    filter: 'all' as Filter,
    toasts: [],
  }))
  const toastId = useRef(0)

  const hydrated = useRef(false)
  useEffect(() => {
    dispatch({ type: 'hydrate', saved: load() })
    hydrated.current = true
    rehydrateBag()
  }, [])

  useEffect(() => {
    if (!hydrated.current) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ wishlist: state.wishlist }))
    } catch {
      /* ignore */
    }
  }, [state.wishlist])

  // Lock page scroll while an overlay panel is open
  useEffect(() => {
    document.documentElement.style.overflow = state.panel ? 'hidden' : ''
  }, [state.panel])

  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++toastId.current
    dispatch({ type: 'toast', toast: { ...t, id } })
    setTimeout(() => dispatch({ type: 'dismiss', id }), 3800)
  }, [])

  const toggleWish = useCallback(
    (p: Product) => {
      const had = state.wishlist.includes(p.id)
      dispatch({ type: 'toggleWish', id: p.id })
      toast({ title: had ? 'Removed from wishlist' : 'Saved to wishlist', body: `${p.brand} ${p.name}`, image: p.image })
    },
    [state.wishlist, toast],
  )

  return {
    ...state,
    toggleWish,
    toast,
    isWished: (id: string) => state.wishlist.includes(id),
    open: (panel: Panel) => dispatch({ type: 'panel', panel }),
    openQuick: (id: string) => dispatch({ type: 'quick', id }),
    close: () => dispatch({ type: 'panel', panel: null }),
    setFilter: (filter: Filter) => dispatch({ type: 'filter', filter }),
    dismiss: (id: number) => dispatch({ type: 'dismiss', id }),
  }
}

const StoreContext = createContext<ReturnType<typeof useStoreValue> | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const value = useStoreValue()
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>')
  return ctx
}
