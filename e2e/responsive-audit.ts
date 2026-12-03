import type { Page } from '@playwright/test'

/**
 * In-page layout audit used by responsive.spec.ts. Looks at what is on screen right now and reports:
 *  - overflowX     the document is wider than the viewport (horizontal page scroll)
 *  - offscreen     visible content (text, controls, media) poking out past the left/right edge and not clipped by
 *                  anything inside the page, so it is cut off by the window
 *  - clipped       text cut off by an overflow-hidden box without an ellipsis (truncate is fine)
 *  - overlaps      two pieces of text drawn on top of each other
 *  - targets       (touch only) tap targets smaller than 40 × 40 px that sit closer than 40 px to another target
 *  - tinyText      (phones only) running text under 12 px (uppercase mono labels and badges are a design idiom and allowed)
 *  - covered       (optional) text hidden under a fixed/sticky bar
 */
export interface AuditOptions {
  touch: boolean
  phone: boolean
  /** Only audit inside this element (e.g. an open dialog) */
  scope?: string
  /** Report text sitting under fixed/sticky elements (use at the very bottom of a page) */
  covered?: boolean
}

export interface AuditReport {
  overflowX: number
  offscreen: string[]
  clipped: string[]
  overlaps: string[]
  targets: string[]
  tinyText: string[]
  covered: string[]
}

export async function audit(page: Page, opts: AuditOptions): Promise<AuditReport> {
  return page.evaluate(async (o) => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const root: Element = (o.scope && document.querySelector(o.scope)) || document.body

    const desc = (el: Element) => {
      const h = el as HTMLElement
      const id = h.id ? `#${h.id}` : ''
      const tid = h.dataset?.testid ? `[${h.dataset.testid}]` : ''
      const label = el.getAttribute('aria-label') ? `"${el.getAttribute('aria-label')}"` : ''
      const text = (h.innerText ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
      return `${el.tagName.toLowerCase()}${id}${tid}${label}${text && !label ? ` "${text}"` : ''}`
    }
    const fmt = (r: DOMRect) => `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}`

    const hiddenCache = new Map<Element, boolean>()
    /** display/visibility/opacity/aria-hidden/inert anywhere up the tree */
    const hidden = (el: Element): boolean => {
      if (hiddenCache.has(el)) return hiddenCache.get(el)!
      let res = false
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) res = true
      else if (el.getAttribute('aria-hidden') === 'true' || (el as HTMLElement).inert) res = true
      else if (el.parentElement && el.parentElement !== document.documentElement) res = hidden(el.parentElement)
      hiddenCache.set(el, res)
      return res
    }
    const isFixed = (el: Element) => {
      for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
        const p = getComputedStyle(n).position
        if (p === 'fixed' || p === 'sticky') return n
      }
      return null
    }
    /** Nearest ancestor (inside body) that clips horizontally / vertically */
    const clipper = (el: Element, axis: 'x' | 'y') => {
      for (let n = el.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
        const cs = getComputedStyle(n)
        const ov = axis === 'x' ? cs.overflowX : cs.overflowY
        if (ov !== 'visible') return n
        if (cs.clipPath && cs.clipPath !== 'none') return n
      }
      return null
    }
    const sr = (r: DOMRect) => r.width <= 2 || r.height <= 2
    const onScreen = (r: DOMRect) => r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw

    // Text-bearing elements: those with their own non-blank text node
    const all = Array.from(root.querySelectorAll('*')).filter((el) => !(el instanceof SVGElement) || el.tagName === 'svg')
    const ownText = (el: Element) => Array.from(el.childNodes).filter((n) => n.nodeType === 3 && n.textContent!.trim().length > 0) as Text[]
    /** Text line boxes trimmed to the glyphs (a line box is taller than the letters when line-height < 1.2) */
    const textRects = (el: Element) => {
      const out: DOMRect[] = []
      const fs = parseFloat(getComputedStyle(el).fontSize) || 16
      for (const t of ownText(el)) {
        const range = document.createRange()
        range.selectNodeContents(t)
        for (const r of Array.from(range.getClientRects())) {
          if (r.width <= 1 || r.height <= 1) continue
          const mid = r.top + r.height / 2
          const half = Math.min(r.height / 2, fs * 0.42)
          out.push(new DOMRect(r.left, mid - half, r.width, half * 2))
        }
      }
      return out
    }
    /** The part of a rect left after every clipping ancestor (and the viewport) cuts it */
    const visiblePart = (el: Element, r: DOMRect) => {
      let l = Math.max(0, r.left)
      let t = Math.max(0, r.top)
      let rr = Math.min(vw, r.right)
      let b = Math.min(vh, r.bottom)
      // (the element's own overflow clips its text too, e.g. `truncate`)
      for (let n: Element | null = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
        const cs = getComputedStyle(n)
        const c = n.getBoundingClientRect()
        if (cs.overflowX !== 'visible' || (cs.clipPath && cs.clipPath !== 'none')) {
          l = Math.max(l, c.left)
          rr = Math.min(rr, c.right)
        }
        if (cs.overflowY !== 'visible' || (cs.clipPath && cs.clipPath !== 'none')) {
          t = Math.max(t, c.top)
          b = Math.min(b, c.bottom)
        }
      }
      return rr - l > 0.5 && b - t > 0.5 ? new DOMRect(l, t, rr - l, b - t) : null
    }
    /** Anything between el and stop is moving (marquees, rolling digits, reveal animations) */
    const animated = new Set<Element>()
    for (const a of document.getAnimations()) {
      const tgt = (a.effect as KeyframeEffect | null)?.target
      if (tgt && a.playState === 'running') animated.add(tgt)
    }
    // JS-driven motion (marquees, parallax, rolling digits) doesn't show up in getAnimations: sample positions twice
    const all0 = Array.from(root.querySelectorAll('*'))
    const before = all0.map((el) => el.getBoundingClientRect())
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 150)))
    all0.forEach((el, i) => {
      const a = before[i]
      const b = el.getBoundingClientRect()
      if (Math.abs(a.left - b.left) > 0.5 || Math.abs(a.top - b.top) > 0.5) animated.add(el)
    })
    const moving = (el: Element, stop: Element | null) => {
      if (animated.has(el)) return true
      for (let n: Element | null = el.parentElement; n && n !== stop && n !== document.body; n = n.parentElement) {
        if (animated.has(n)) return true
      }
      return false
    }
    /** Tap area: the box, grown by a ::before/::after hit area (stretched links, .tap-area) */
    const hitRect = (el: Element) => {
      const r = el.getBoundingClientRect()
      let [L, T, R, B] = [r.left, r.top, r.right, r.bottom]
      const own = getComputedStyle(el)
      const positioned = own.position !== 'static'
      // a hit area that sticks out of an overflow-clipped box is clipped too
      if (positioned && (own.overflowX !== 'visible' || own.overflowY !== 'visible')) return r
      for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(el, pseudo)
        if (ps.content === 'none' || ps.content === 'normal' || ps.position !== 'absolute') continue
        if (!positioned) {
          const cb = (el as HTMLElement).offsetParent?.getBoundingClientRect()
          if (cb) [L, T, R, B] = [Math.min(L, cb.left), Math.min(T, cb.top), Math.max(R, cb.right), Math.max(B, cb.bottom)]
          continue
        }
        const px = (v: string) => parseFloat(v) || 0
        ;[L, T, R, B] = [Math.min(L, r.left + px(ps.left)), Math.min(T, r.top + px(ps.top)), Math.max(R, r.right - px(ps.right)), Math.max(B, r.bottom - px(ps.bottom))]
      }
      return new DOMRect(L, T, R - L, B - T)
    }

    const report = { overflowX: 0, offscreen: [] as string[], clipped: [] as string[], overlaps: [] as string[], targets: [] as string[], tinyText: [] as string[], covered: [] as string[] }
    report.overflowX = Math.max(0, document.documentElement.scrollWidth - vw, document.body.scrollWidth - vw)

    const texts: { el: Element; rects: DOMRect[]; fixed: Element | null }[] = []
    for (const el of all) {
      if (hidden(el)) continue
      const r = el.getBoundingClientRect()
      if (sr(r)) continue
      const tag = el.tagName
      const media = tag === 'IMG' || tag === 'CANVAS' || tag === 'VIDEO' || tag === 'svg' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A'
      const rects = textRects(el)
      if (!media && !rects.length) continue
      const fixed = isFixed(el)

      // ---- off the side of the screen (only things in the vertical viewport, so off-canvas drawers etc. don't count)
      if (r.bottom > 0 && r.top < vh) {
        const boxes = rects.length ? rects : [r]
        const out = boxes.some((b) => b.right > vw + 1 || b.left < -1)
        if (out) {
          const c = clipper(el, 'x')
          const cr = c?.getBoundingClientRect()
          const clippedInside = cr && cr.left >= -1 && cr.right <= vw + 1
          if (!clippedInside) report.offscreen.push(`${desc(el)} @ ${fmt(r)}`)
        }
      }

      if (!rects.length || !onScreen(r)) continue
      const vis = rects.map((b) => visiblePart(el, b)).filter((b): b is DOMRect => !!b)
      if (!vis.length) continue // scrolled/clipped fully out of sight
      texts.push({ el, rects: vis, fixed })
      const cs = getComputedStyle(el)

      // ---- text partly cut off by an overflow box (no ellipsis; scroll areas and moving things are fine)
      if (cs.textOverflow !== 'ellipsis') {
        for (const axis of ['x', 'y'] as const) {
          const c = clipper(el, axis)
          if (!c) continue
          const ccs = getComputedStyle(c)
          const ov = axis === 'x' ? ccs.overflowX : ccs.overflowY
          if (ccs.textOverflow === 'ellipsis' || ov === 'auto' || ov === 'scroll' || moving(el, c)) continue
          const cr = c.getBoundingClientRect()
          const cut = rects.some((b) => {
            const inside = axis === 'x' ? Math.min(b.right, cr.right) - Math.max(b.left, cr.left) : Math.min(b.bottom, cr.bottom) - Math.max(b.top, cr.top)
            const out = axis === 'x' ? b.right > cr.right + 2 || b.left < cr.left - 2 : b.bottom > cr.bottom + 2 || b.top < cr.top - 2
            return inside > 0 && out
          })
          if (cut) {
            report.clipped.push(`${desc(el)} (${axis}) in ${desc(c)} @ ${fmt(rects[0])} box ${fmt(cr)}`)
            break
          }
        }
      }

      // ---- tiny running text on phones
      if (o.phone) {
        const size = parseFloat(cs.fontSize)
        const txt = ownText(el).map((t) => t.textContent!.trim()).join(' ')
        const label = cs.textTransform === 'uppercase' || /mono/i.test(cs.fontFamily) || tag === 'KBD'
        if (size < 12 && !label && txt.length > 24) report.tinyText.push(`${desc(el)} ${size}px`)
      }
    }

    // ---- text on text (excluding things inside fixed bars, which float over content by design)
    const flat = texts.filter((t) => !t.fixed)
    for (let i = 0; i < flat.length; i++) {
      for (let j = i + 1; j < flat.length; j++) {
        const a = flat[i]
        const b = flat[j]
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue
        if (moving(a.el, null) || moving(b.el, null)) continue
        const hit = a.rects.some((ra) =>
          b.rects.some((rb) => Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left) > 3 && Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) > 4),
        )
        if (hit) report.overlaps.push(`${desc(a.el)} @ ${fmt(a.rects[0])}  ×  ${desc(b.el)} @ ${fmt(b.rects[0])}`)
      }
    }

    // ---- text under a fixed / sticky bar
    if (o.covered) {
      const bars = Array.from(document.querySelectorAll('body *')).filter((el) => {
        const cs = getComputedStyle(el)
        if (cs.position !== 'fixed' || hidden(el) || cs.pointerEvents === 'none') return false
        const r = el.getBoundingClientRect()
        return !sr(r) && onScreen(r) && r.width < vw * 1.01 && r.height < vh * 0.5
      })
      for (const t of flat) {
        for (const bar of bars) {
          const br = bar.getBoundingClientRect()
          if (t.rects.some((r) => Math.min(r.right, br.right) - Math.max(r.left, br.left) > 2 && Math.min(r.bottom, br.bottom) - Math.max(r.top, br.top) > 2))
            report.covered.push(`${desc(t.el)} under ${desc(bar)}`)
        }
      }
    }

    // ---- tap targets
    if (o.touch) {
      const sel = 'a[href], button, [role="button"], [role="tab"], [role="radio"], [role="checkbox"], [role="option"] > button, input:not([type="hidden"]), select, textarea, summary'
      const targets = Array.from(root.querySelectorAll(sel))
        // (role="radio" etc. on a plain, unfocusable element is a status display, not a control)
        .filter((el) => !hidden(el) && !(el as HTMLButtonElement).disabled && (el as HTMLElement).tabIndex >= 0)
        // a form control wrapped in a label is tapped through the whole label
        .map((el) => {
          const lab = el.matches('input, [role="radio"], [role="checkbox"]') ? el.closest('label') : null
          return { el: (lab ?? el) as Element, r: hitRect(lab ?? el) }
        })
        .filter(({ el, r }) => !sr(r) && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw && visiblePart(el, r))
      // a control nested in another control counts once (the outer one)
      const outer = targets.filter((t, i) => !targets.some((u, j) => (u.el !== t.el && u.el.contains(t.el)) || (u.el === t.el && j < i)))
      for (const t of outer) {
        const { el, r } = t
        if (Math.min(r.width, r.height) >= 39.5) continue
        // inline links inside running text are exempt
        const cs = getComputedStyle(el)
        if (cs.display === 'inline' && el.parentElement && (el.parentElement.textContent ?? '').trim().length > (el.textContent ?? '').trim().length + 10) continue
        // navbar, menus, sticky bars and close buttons are always full-size
        const strict = !!el.closest('header, nav, [data-testid="sticky-bar"]') || /close|dismiss|menu/i.test(el.getAttribute('aria-label') ?? '')
        // elsewhere a small target is OK when a 40px square centred on it touches no other target (WCAG 2.5.8 spacing)
        const cx = r.left + r.width / 2
        const cy = r.top + r.height / 2
        const box = { l: cx - 20, r: cx + 20, t: cy - 20, b: cy + 20 }
        const crowded = outer.some((u) => {
          if (u === t || u.el.contains(el) || el.contains(u.el)) return false
          const q = u.r
          return Math.min(box.r, q.right) - Math.max(box.l, q.left) > 0 && Math.min(box.b, q.bottom) - Math.max(box.t, q.top) > 0
        })
        if (strict || Math.min(r.width, r.height) < 24 || crowded) report.targets.push(`${desc(el)} ${Math.round(r.width)}×${Math.round(r.height)}`)
      }
    }
    for (const k of ['offscreen', 'clipped', 'overlaps', 'targets', 'tinyText', 'covered'] as const) report[k] = [...new Set(report[k])]
    return report
  }, opts)
}

/** Box of an element in viewport pixels (null when absent / not rendered). */
export async function box(page: Page, selector: string) {
  return page.evaluate((s) => {
    const el = document.querySelector(s)
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
  }, selector)
}

/**
 * Bounding box of the travelling 3D laptop, read from the pixels of its canvas alone: every other element is made
 * invisible for one screenshot with a transparent background, and the opaque pixels are measured in the page.
 */
export async function companionBox(page: Page) {
  const ok = await page.evaluate(() => {
    const canvas = Array.from(document.querySelectorAll('canvas')).find((c) => {
      if (c.closest('[role="dialog"]')) return false
      for (let n: Element | null = c; n; n = n.parentElement) if (getComputedStyle(n).position === 'fixed') return true
      return false
    })
    if (!canvas) return false
    canvas.setAttribute('data-audit-companion', '')
    const st = document.createElement('style')
    st.id = 'audit-companion-style'
    st.textContent =
      'html,body{background:transparent!important}body *{visibility:hidden!important}[data-audit-companion]{visibility:visible!important}.grain::after{display:none!important}'
    document.head.appendChild(st)
    return true
  })
  if (!ok) return null
  const png = await page.screenshot({ omitBackground: true })
  await page.evaluate(() => document.getElementById('audit-companion-style')?.remove())
  return page.evaluate(async (b64) => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const x = c.getContext('2d', { willReadFrequently: true })!
    x.drawImage(img, 0, 0)
    const d = x.getImageData(0, 0, c.width, c.height).data
    let l = c.width
    let t = c.height
    let r = -1
    let bt = -1
    for (let y = 0; y < c.height; y += 2)
      for (let xx = 0; xx < c.width; xx += 2)
        if (d[(y * c.width + xx) * 4 + 3] > 160) {
          if (xx < l) l = xx
          if (xx > r) r = xx
          if (y < t) t = y
          if (y > bt) bt = y
        }
    if (r < 0) return { empty: true as const }
    // screenshot pixels → CSS pixels
    const k = c.width / window.innerWidth
    return { empty: false as const, left: l / k, top: t / k, right: r / k, bottom: bt / k, width: (r - l) / k, height: (bt - t) / k }
  }, png.toString('base64'))
}
