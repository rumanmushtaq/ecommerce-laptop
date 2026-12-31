import { ArrowLeft, ArrowRight, ArrowUpRight, Clock, MapPin, Phone, Star } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNear } from '../../lib/useNear'
import { useSiteContent } from '../providers/SiteContent'

const AVATARS = ['#f9d648', '#f08a00', '#6366f1', '#10b981', '#ef4444', '#0ea5e9']

function GoogleG({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className}>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

function GoldStars({ value, size, className = '' }: { value: number; size: number; className?: string }) {
  return (
    <span role="img" aria-label={`${value} out of 5 stars`} className={`inline-flex gap-0.5 ${className}`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} width={size} height={size} strokeWidth={0} className={n <= Math.round(value) ? 'fill-[#fbbc04]' : 'fill-current opacity-20'} />
      ))}
    </span>
  )
}

const initials = (name: string) =>
  name
    .replace(/[^\p{L}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')

/** The shop's Google rating, reviews and map (admin → Content → Google reviews and map). The last section before the footer. */
export function GoogleReviews() {
  const g = useSiteContent('googleReviews')
  const row = useRef<HTMLUListElement>(null)
  const map = useRef<HTMLDivElement>(null)
  // Google's map is heavy: it only loads once the visitor gets close to it
  const mapNear = useNear(map, false, 400)
  const [ends, setEnds] = useState({ start: true, end: true })

  const measure = useCallback(() => {
    const el = row.current
    if (el) setEnds({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 })
  }, [])
  useEffect(() => {
    const el = row.current
    if (!el) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure, g.items.length])

  if (!g.enabled) return null
  const slide = (dir: 1 | -1) => row.current?.scrollBy({ left: dir * (row.current.querySelector('li')?.offsetWidth ?? 320), behavior: 'smooth' })
  const arrow = 'grid h-12 w-12 place-items-center rounded-full border border-fg/10 bg-fg/[0.03] transition-colors hover:bg-fg/10 disabled:opacity-35'
  const place = encodeURIComponent(`${g.name}, ${g.address}`)

  return (
    <section id="google-reviews" aria-label="Google reviews and shop location" className="relative z-[31] mx-auto max-w-[1520px] scroll-mt-16 section-pad pb-24 pt-8 md:pb-32">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5 rounded-3xl bg-[#1b1b1d] px-6 py-6 text-white sm:px-9">
        <div className="flex items-center gap-4 sm:gap-5">
          <GoogleG className="h-9 w-9 shrink-0 sm:h-11 sm:w-11" />
          <span className="text-[2.9rem] font-semibold leading-none tracking-tight text-[#f9d648] tabular-nums sm:text-6xl" data-testid="google-rating">
            {Number(g.rating).toFixed(1)}
          </span>
          <span className="min-w-0">
            <GoldStars value={Number(g.rating)} size={20} />
            <span className="mt-1 block text-sm text-white/65" data-testid="google-total">
              {g.total.toLocaleString('en-US')} Google {g.total === 1 ? 'review' : 'reviews'}
            </span>
          </span>
        </div>
        <a
          href={g.reviewUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-cursor="hover"
          className="inline-flex h-12 items-center gap-2 rounded-full bg-[#f9d648] px-7 text-[15px] font-semibold text-[#171512] transition-colors hover:bg-[#ffe26a] max-sm:w-full max-sm:justify-center"
        >
          Write a review <ArrowRight className="h-4 w-4" />
        </a>
      </div>

      <div className="mt-12 flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow">What our customers say</p>
          <h2 className="mt-3 text-[clamp(2rem,4vw,3.2rem)] font-medium leading-none tracking-[-0.04em]">
            Google <span className="font-serif font-normal italic text-ember-fg">reviews</span>
          </h2>
        </div>
        {!(ends.start && ends.end) && (
          <div className="flex gap-3">
            <button onClick={() => slide(-1)} disabled={ends.start} aria-label="Previous reviews" className={arrow} data-cursor="hover">
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button onClick={() => slide(1)} disabled={ends.end} aria-label="More reviews" className={arrow} data-cursor="hover">
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {g.items.length > 0 && (
        <ul ref={row} onScroll={measure} tabIndex={0} aria-label="Reviews" className="no-scrollbar mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto">
          {g.items.map((r, i) => (
            <li
              key={i}
              data-testid="google-review"
              className="min-w-[min(85%,340px)] max-w-[680px] flex-1 snap-start rounded-3xl border border-fg/[0.08] bg-coal p-6 sm:p-7"
            >
              <div className="flex items-center gap-3">
                <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-sm font-semibold text-[#171512]" style={{ background: AVATARS[i % AVATARS.length] }}>
                  {initials(r.name)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{r.name}</span>
                  {r.when && <span className="block text-[13px] text-mist">{r.when}</span>}
                </span>
                <GoogleG className="ml-auto h-5 w-5 shrink-0" />
              </div>
              <GoldStars value={r.rating} size={18} className="mt-4 text-bone" />
              {r.text ? <p className="mt-3 text-[15px] leading-relaxed text-bone/80">{r.text}</p> : <p className="mt-3 text-[15px] text-mist">Left a rating without a comment.</p>}
            </li>
          ))}
        </ul>
      )}

      <div ref={map} className="relative mt-6 overflow-hidden rounded-3xl border border-fg/[0.08] bg-coal">
        <div className="h-[340px] md:h-[440px]">
          {mapNear && (
            <iframe
              title={`${g.name} on Google Maps`}
              src={`https://www.google.com/maps?q=${place}&z=16&output=embed`}
              className="h-full w-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          )}
        </div>
        <address className="p-6 text-sm not-italic md:absolute md:bottom-10 md:right-20 md:w-[340px] md:rounded-2xl md:border md:border-fg/[0.08] md:bg-ink md:shadow-[0_30px_80px_-30px_color-mix(in_srgb,var(--shade)_80%,transparent)]">
          <p className="text-lg font-medium">Visit our shop</p>
          <p className="mt-3 flex gap-2.5 text-bone/80">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ember-fg" /> {g.address}
          </p>
          {g.phone && (
            <p className="mt-2.5 flex gap-2.5 text-bone/80">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-ember-fg" />
              <a href={`tel:${g.phone.replace(/[^+\d]/g, '')}`} className="tap-area hover:text-ember-fg">
                {g.phone}
              </a>
            </p>
          )}
          {g.hours && (
            <p className="mt-2.5 flex gap-2.5 text-bone/80">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-ember-fg" /> {g.hours}
            </p>
          )}
          <a
            href={g.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-cursor="hover"
            className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-bone text-sm font-medium text-ink transition-colors hover:bg-ember hover:text-night"
          >
            Open in Google Maps <ArrowUpRight className="h-4 w-4" />
          </a>
        </address>
      </div>
    </section>
  )
}
