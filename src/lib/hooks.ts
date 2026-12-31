import { smooth } from './smoothScroll'
import { useEffect, useState } from 'react'

export function useMediaQuery(query: string) {
  // Starts false on the server and first client render (no hydration mismatch), then syncs
  const [match, setMatch] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatch(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return match
}

/** True on devices with a precise hovering pointer (mouse / trackpad). */
export const useFinePointer = () => useMediaQuery('(hover: hover) and (pointer: fine)')

let webglCache: boolean | null = null
export function hasWebGL() {
  if (webglCache !== null) return webglCache
  try {
    const c = document.createElement('canvas')
    webglCache = !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    webglCache = false
  }
  return webglCache
}

/** WebGL support, known only after mount: null while unknown so server and client render the same markup. */
export function useWebGL() {
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => setOk(hasWebGL()), [])
  return ok
}

type Nav = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }

/** Whether this device should run live 3D: WebGL, no reduced motion / data saver, 4+ cores, 4GB+ RAM, tablet width or wider. */
function capable3D() {
  if (!hasWebGL()) return false
  const nav = navigator as Nav
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || nav.connection?.saveData) return false
  if ((nav.hardwareConcurrency ?? 4) < 4 || (nav.deviceMemory ?? 8) < 4) return false
  return window.matchMedia('(min-width: 768px)').matches
}

/** 'high' devices get post-processing and live shadows; everyone else gets the lean scene. */
export function gpuTier(): 'high' | 'mid' {
  const nav = navigator as Nav
  return (nav.hardwareConcurrency ?? 4) >= 8 && (nav.deviceMemory ?? 8) >= 8 ? 'high' : 'mid'
}

/** Live 3D allowed on this device; null until known (after mount). */
export function useCan3D() {
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => setOk(capable3D()), [])
  return ok
}

/** Real graphics hardware. Without it the browser draws WebGL on the CPU, and the 3D laptop would freeze the page for seconds. */
function hasGpu() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    if (!gl) return false
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return !/swiftshader|llvmpipe|software|basic render/i.test(name)
  } catch {
    return false
  }
}

const QUIET_MS = 2500
const BUSY_EVENTS = ['scroll', 'wheel', 'pointerdown', 'touchstart', 'keydown'] as const

/**
 * True once the page has loaded and the visitor has paused for a moment, on capable devices only.
 * The hero shows a still image until then, so the heavy 3D start never lands on a click or a scroll.
 */
export function useDeferred3D() {
  const [go, setGo] = useState(false)
  useEffect(() => {
    if (!capable3D() || !hasGpu()) return
    let idle = 0
    let wait = 0
    const ric = (window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1200))) as (cb: () => void, o?: { timeout: number }) => number
    const cancel = () => {
      window.clearTimeout(wait)
      ;(window.cancelIdleCallback ?? window.clearTimeout)(idle)
    }
    const stop = () => {
      cancel()
      window.removeEventListener('load', start)
      BUSY_EVENTS.forEach((e) => window.removeEventListener(e, start))
    }
    // (Re)start the countdown: on load, and every time the visitor does something
    function start() {
      cancel()
      if (document.readyState !== 'complete') return
      wait = window.setTimeout(() => {
        idle = ric(() => {
          stop()
          setGo(true)
        }, { timeout: 3000 })
      }, QUIET_MS)
    }
    if (document.readyState === 'complete') start()
    else window.addEventListener('load', start)
    BUSY_EVENTS.forEach((e) => window.addEventListener(e, start, { passive: true }))
    return stop
  }, [])
  return go
}

/** Smoothly scroll to a section id. Off the landing page, landing sections open the home page at that section. */
export function scrollToId(id: string) {
  const el = document.getElementById(id)
  if (!el) {
    if (window.location.pathname !== '/') window.location.assign(`/#${id}`)
    return
  }
  if (smooth.lenis) smooth.lenis.scrollTo(el, { offset: -8, duration: 1.4 })
  else el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
