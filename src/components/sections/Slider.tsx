import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react'
import { useMediaQuery } from '../../lib/hooks'
import type { SiteContentMap } from '../../shared/schemas/content'
import { useSiteContent } from '../providers/SiteContent'

type Slide = SiteContentMap['slider']['slides'][number]

/** Slides the visitor sees, or none when the slider is switched off in the admin. */
function useSlides(): Slide[] {
  const { enabled, slides } = useSiteContent('slider')
  return enabled ? slides.filter((s) => s.visible) : []
}

/** Cloudinary shrinks uploads to what the slider needs; other links are used as they are. */
const sized = (url: string, width: number) => url.replace(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?=v\d+\/)/, `$1f_auto,q_auto,c_limit,w_${width}/`)

/** A target is a site path ("/shop") or a section of this page ("offers"). */
function SlideLink({ target, className, label, children }: { target: string; className: string; label?: string; children?: ReactNode }) {
  const props = { className, 'aria-label': label, 'data-cursor': 'hover', children }
  return target.startsWith('/') ? <Link href={target} {...props} /> : <a href={`#${target}`} {...props} />
}

function SlideCopy({ slide: s, active }: { slide: Slide; active: boolean }) {
  const dark = s.tone === 'dark'
  // Lines follow each other in; leaving slides fade as one with their picture
  const line = (i: number) => ({
    className: `transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none ${active ? 'opacity-100' : 'translate-y-5 opacity-0 motion-reduce:translate-y-0'}`,
    style: { transitionDelay: active ? `${150 + i * 80}ms` : '0ms' },
  })
  return (
    <div className={`relative flex h-full max-w-[700px] flex-col items-start px-6 pt-9 max-[379px]:px-5 sm:px-10 md:justify-center md:pb-10 md:pl-24 md:pt-0 xl:pl-28 ${dark ? 'text-[#1a1612]' : 'text-white'}`}>
      {s.label && (
        <div {...line(0)}>
          <p className={`mb-4 rounded-full px-3.5 py-1.5 text-[13px] font-medium backdrop-blur-md md:mb-5 ${dark ? 'bg-black/[0.07]' : 'bg-white/[0.14]'}`}>{s.label}</p>
        </div>
      )}
      {(s.title || s.accent) && (
        <div {...line(1)}>
          <h2 className="text-balance text-[clamp(2.35rem,5vw,4.75rem)] font-semibold leading-[1.02] tracking-[-0.04em]">
            {s.title}
            {s.accent && <span className={`block ${dark ? 'text-[#b8480a]' : 'text-[#ff9d54]'}`}>{s.accent}</span>}
          </h2>
        </div>
      )}
      {s.text && (
        <div {...line(2)}>
          <p className={`mt-4 max-w-[430px] text-[15px] leading-relaxed md:mt-5 md:text-[17px] ${dark ? 'text-[#1a1612]/80' : 'text-white/85'}`}>{s.text}</p>
        </div>
      )}
      {(s.button || s.button2) && (
        <div {...line(3)}>
          <div className="mt-5 flex flex-wrap gap-2 md:mt-8 md:gap-3">
            {s.button && s.target && (
              <SlideLink
                target={s.target}
                className="group inline-flex h-11 items-center gap-2 rounded-full bg-[#ff7a1a] px-5 text-sm max-[379px]:px-4 font-semibold text-[#17110b] transition-[background-color,transform] duration-300 hover:bg-[#ff9244] active:scale-[0.98] md:h-14 md:px-8 md:text-base"
              >
                {s.button}
                <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </SlideLink>
            )}
            {s.button2 && s.target2 && (
              <SlideLink
                target={s.target2}
                className={`inline-flex h-11 items-center rounded-full border px-5 text-sm max-[379px]:px-4 font-medium backdrop-blur-sm transition-colors duration-300 active:scale-[0.98] md:h-14 md:px-8 md:text-base ${
                  dark ? 'border-[#1a1612]/35 hover:bg-[#1a1612]/[0.07]' : 'border-white/45 hover:bg-white/[0.12]'
                }`}
              >
                {s.button2}
              </SlideLink>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** Banner slider below the products on the landing page. Slides, texts, links and timing are edited in the admin (Site content). */
export function Slider() {
  const { seconds } = useSiteContent('slider')
  const slides = useSlides()
  const count = slides.length
  const ref = useRef<HTMLElement>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const reduce = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [at, setAt] = useState(0)
  /** Pictures that may download: the one on show and, once it has arrived, its neighbours */
  const [wanted, setWanted] = useState(() => new Set([0]))
  const [stopped, setStopped] = useState(false)
  const [held, setHeld] = useState(false)
  const [onScreen, setOnScreen] = useState(true)

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.35 })
    if (ref.current) io.observe(ref.current)
    return () => io.disconnect()
  }, [])

  const want = (...i: number[]) => setWanted((w) => (i.every((n) => w.has(n)) ? w : new Set([...w, ...i])))
  // The first picture is often there before React is, so its onLoad never fires
  useEffect(() => {
    if (ref.current?.querySelector<HTMLImageElement>('[data-active="true"] img')?.complete) want((at + 1) % count, (at - 1 + count) % count)
  }, [at, count])

  if (count === 0) return null
  const auto = count > 1 && !stopped && !reduce
  const go = (to: number) => {
    const next = (to + count) % count
    want(next)
    setAt(next)
  }
  const onTouchEnd = (e: TouchEvent) => {
    const from = touch.current
    touch.current = null
    if (!from || count < 2) return
    const dx = e.changedTouches[0].clientX - from.x
    const dy = e.changedTouches[0].clientY - from.y
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) go(at + (dx < 0 ? 1 : -1))
  }
  const round = 'grid h-11 w-11 place-items-center rounded-full bg-black/45 text-white backdrop-blur-md transition-colors duration-300 hover:bg-black/70'

  return (
    <section
      ref={ref}
      aria-roledescription="carousel"
      aria-label="Highlights"
      data-testid="slider"
      // Above the travelling 3D laptop (z-30), which would otherwise float over the slides and their buttons
      className="relative z-[31] px-3 pb-20 md:px-5 md:pb-28"
      onKeyDown={(e) => {
        if (count < 2 || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
        e.preventDefault()
        go(at + (e.key === 'ArrowRight' ? 1 : -1))
      }}
      // Someone reading with the keyboard or reaching for a button is not moved on
      onFocus={(e) => setHeld(e.target.matches(':focus-visible'))}
      onBlur={() => setHeld(false)}
    >
      <div
        className="relative mx-auto h-[min(calc(100svh-190px),640px)] min-h-[500px] max-w-[1520px] touch-pan-y overflow-hidden rounded-[24px] bg-fg/[0.06] md:aspect-[20/9] md:h-auto md:max-h-[calc(100svh-150px)] md:min-h-[430px] md:w-full md:rounded-[32px]"
        onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={onTouchEnd}
      >
        {slides.map((s, i) => {
          const active = i === at
          const words = !!(s.label || s.title || s.accent || s.text)
          const alt = words ? '' : s.button || `Highlight ${i + 1}`
          return (
            <div
              key={i}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              inert={!active}
              data-testid="slide"
              data-active={active}
              className={`absolute inset-0 transition-opacity duration-700 ease-out motion-reduce:duration-0 ${active ? 'z-[1] opacity-100' : 'opacity-0'}`}
            >
              {wanted.has(i) && (
                <picture>
                  {s.phoneImage && <source media="(max-width: 767px)" srcSet={sized(s.phoneImage.url, 1000)} />}
                  <img
                    src={sized(s.image.url, 2000)}
                    alt={alt}
                    draggable={false}
                    decoding="async"
                    loading="lazy"
                    onLoad={() => active && want((i + 1) % count, (i - 1 + count) % count)}
                    className={`absolute inset-0 h-full w-full object-cover transition-transform max-md:object-bottom duration-[1400ms] ease-out motion-reduce:transition-none ${active ? 'scale-100' : 'scale-[1.04]'}`}
                  />
                </picture>
              )}
              {words && (
                <div
                  aria-hidden
                  className={`absolute inset-0 max-md:bg-gradient-to-b md:bg-gradient-to-r ${s.tone === 'dark' ? 'from-white/70 via-white/20 to-transparent to-60%' : 'from-black/65 via-black/25 to-transparent to-60%'}`}
                />
              )}
              {/* No button: the whole picture is the link */}
              {!s.button && s.target && <SlideLink target={s.target} className="absolute inset-0 z-[1]" label={[s.title, s.accent].filter(Boolean).join(' ') || alt} />}
              <SlideCopy slide={s} active={active} />
            </div>
          )
        })}

        {count > 1 && (
          <>
            <button type="button" aria-label="Previous slide" onClick={() => go(at - 1)} className={`${round} absolute left-5 top-1/2 z-[3] -translate-y-1/2 max-md:hidden`} data-cursor="hover">
              <ChevronLeft aria-hidden className="h-5 w-5" />
            </button>
            <button type="button" aria-label="Next slide" onClick={() => go(at + 1)} className={`${round} absolute right-5 top-1/2 z-[3] -translate-y-1/2 max-md:hidden`} data-cursor="hover">
              <ChevronRight aria-hidden className="h-5 w-5" />
            </button>
            <div className="absolute inset-x-4 bottom-3 z-[3] flex items-center gap-3 rounded-full bg-black/45 py-0 pl-4 pr-1 backdrop-blur-md md:inset-x-5 md:bottom-4">
              <div className="flex flex-1 gap-2">
                {slides.map((_, i) => (
                  <button key={i} type="button" aria-label={`Show slide ${i + 1}`} aria-current={i === at || undefined} onClick={() => go(i)} className="group h-11 flex-1" data-cursor="hover">
                    <span className="block h-1 overflow-hidden rounded-full bg-white/30 transition-colors group-hover:bg-white/50">
                      {i <= at && (
                        <span
                          key={`${i === at ? 'run' : 'done'}-${auto}`}
                          data-testid={i === at ? 'slide-progress' : undefined}
                          className={`block h-full origin-left rounded-full bg-[#ff7a1a] ${i === at && auto ? 'slider-fill' : ''}`}
                          style={i === at && auto ? { animationDuration: `${seconds}s`, animationPlayState: held || !onScreen ? 'paused' : 'running' } : undefined}
                          // The bar is the timer, so what you see and when it moves can't drift apart
                          onAnimationEnd={() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches && go(at + 1)}
                        />
                      )}
                    </span>
                  </button>
                ))}
              </div>
              {!reduce && (
                <button type="button" aria-label={stopped ? 'Play slides' : 'Pause slides'} onClick={() => setStopped(!stopped)} className="grid h-11 w-11 place-items-center rounded-full text-white/85 transition-colors hover:text-white" data-cursor="hover">
                  {stopped ? <Play aria-hidden className="h-4 w-4" /> : <Pause aria-hidden className="h-4 w-4" />}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
