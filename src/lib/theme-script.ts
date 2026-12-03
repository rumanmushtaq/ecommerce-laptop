// Shared by the server layout (inline <head> script) and the client theme store: keep this module free of 'use client'.

export type Theme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'noctis-theme'
/** Browser chrome colour (address bar on phones) per theme: the page background. */
export const THEME_COLOR: Record<Theme, string> = { dark: '#0a0a0b', light: '#f6f3ee' }

/** Runs in <head> before paint. Plain ES5, no dependencies; any failure leaves the dark default in place. */
export const THEME_SCRIPT = `(function(){try{var d=document.documentElement,s=null;try{s=localStorage.getItem('${THEME_STORAGE_KEY}')}catch(e){}var t=s==='light'||s==='dark'?s:(window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');d.setAttribute('data-theme',t);d.style.colorScheme=t;var m=document.querySelector('meta[name="theme-color"]');if(!m){m=document.createElement('meta');m.setAttribute('name','theme-color');document.head.appendChild(m)}m.setAttribute('content',t==='light'?'${THEME_COLOR.light}':'${THEME_COLOR.dark}')}catch(e){}})()`

