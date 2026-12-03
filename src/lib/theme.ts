'use client'

import { useEffect } from 'react'
import { create } from 'zustand'
import { THEME_COLOR, THEME_STORAGE_KEY, type Theme } from './theme-script'

/**
 * Light / dark theme.
 *
 * The theme lives on <html data-theme="…">. A tiny inline script in <head> (THEME_SCRIPT, run before the first paint)
 * resolves it — the shopper's saved choice if there is one, otherwise the system's prefers-color-scheme — so the page
 * never flashes the wrong theme. Every colour token in globals.css switches on that attribute, so React only has to
 * know the theme for the few things CSS can't reach (the 3D scenes, motion-animated colours, the toggle's state).
 */
export type { Theme }

interface ThemeState {
  /** The theme on screen. 'dark' until the client has read <html data-theme> (matches the server render). */
  theme: Theme
  /** The shopper's explicit choice; null = following the system. */
  choice: Theme | null
  ready: boolean
  setTheme: (theme: Theme) => void
  toggle: () => void
}

function readStored(): Theme | null {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

function systemTheme(): Theme {
  try {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

/** Puts a theme on the page: <html data-theme>, color-scheme and the browser chrome colour. */
function apply(theme: Theme) {
  const root = document.documentElement
  root.setAttribute('data-theme', theme)
  root.style.colorScheme = theme
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.appendChild(meta)
  }
  meta.content = THEME_COLOR[theme]
}

export const useTheme = create<ThemeState>()((set, get) => ({
  theme: 'dark',
  choice: null,
  ready: false,
  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      /* storage blocked: the choice still applies for this page view */
    }
    apply(theme)
    set({ theme, choice: theme })
  },
  toggle: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
}))

/**
 * Mount once (AppProviders). Reads the theme the head script chose, then keeps following the system
 * until the shopper picks one, and picks up choices made in other tabs.
 */
export function useThemeSync() {
  useEffect(() => {
    // Same rule as the head script; re-evaluated in case the system theme changed while the page was loading
    const choice = readStored()
    const theme: Theme = choice ?? systemTheme()
    apply(theme)
    useTheme.setState({ theme, choice, ready: true })

    let mq: MediaQueryList | null = null
    const onSystem = (e: MediaQueryListEvent) => {
      if (useTheme.getState().choice) return
      const t: Theme = e.matches ? 'light' : 'dark'
      apply(t)
      useTheme.setState({ theme: t })
    }
    try {
      mq = window.matchMedia('(prefers-color-scheme: light)')
      mq.addEventListener('change', onSystem)
    } catch {
      mq = null
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key !== THEME_STORAGE_KEY) return
      const v = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null
      const t = v ?? systemTheme()
      apply(t)
      useTheme.setState({ theme: t, choice: v })
    }
    window.addEventListener('storage', onStorage)
    return () => {
      mq?.removeEventListener('change', onSystem)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
}

/** The theme on screen (for JS-driven colours: 3D scenes, motion values). */
export const useResolvedTheme = () => useTheme((s) => s.theme)
