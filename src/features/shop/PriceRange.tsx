'use client'

import { useState } from 'react'
import { formatPKR } from '../../shared'
import { NumberBox } from './controls'
import { fromRupees, toRupees } from './url'

const thumb =
  'pointer-events-none absolute inset-x-0 top-1/2 h-0 w-full -translate-y-1/2 appearance-none bg-transparent outline-none ' +
  '[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-ember [&::-webkit-slider-thumb]:bg-bone [&::-webkit-slider-thumb]:shadow-[0_0_0_4px_rgba(255,122,26,0.18)] ' +
  '[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-ember [&::-moz-range-thumb]:bg-bone ' +
  'focus-visible:[&::-webkit-slider-thumb]:shadow-[0_0_0_5px_rgba(255,122,26,0.45)]'

const parse = (s: string) => {
  if (s.trim() === '') return undefined
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

/** Pick a slider step that gives roughly 100 stops, rounded to a friendly rupee amount. */
function stepFor(span: number) {
  const raw = span / 100
  for (const s of [100, 500, 1000, 2500, 5000, 10000, 25000, 50000]) if (raw <= s) return s
  return 100000
}

/**
 * Price range in rupees: two boxes plus a two-thumb slider over the facet's min/max. The URL keeps paisa.
 * Edits are reported through `onChange` (debounced by the caller); a bound at the slider's end means "no bound".
 */
export function PriceRange({
  bounds,
  minPrice,
  maxPrice,
  onChange,
}: {
  /** paisa, from facets */
  bounds: { min: number; max: number } | null
  /** paisa, from the URL */
  minPrice?: number
  maxPrice?: number
  onChange: (min: number | undefined, max: number | undefined) => void
}) {
  const lowBound = bounds ? Math.floor(toRupees(bounds.min) / 100) * 100 : 0
  const highBound = bounds ? Math.max(lowBound + 100, Math.ceil(toRupees(bounds.max) / 100) * 100) : 0
  const step = stepFor(highBound - lowBound)

  const fromUrl = { lo: minPrice === undefined ? '' : String(toRupees(minPrice)), hi: maxPrice === undefined ? '' : String(toRupees(maxPrice)) }
  const [text, setText] = useState(fromUrl)
  // When the URL changes from elsewhere (chip removed, back button), show its values; our own commits already match
  const [seen, setSeen] = useState(fromUrl)
  if (seen.lo !== fromUrl.lo || seen.hi !== fromUrl.hi) {
    setSeen(fromUrl)
    setText(fromUrl)
  }

  const commit = (next: { lo: string; hi: string }) => {
    setText(next)
    const lo = parse(next.lo)
    const hi = parse(next.hi)
    onChange(lo === undefined ? undefined : fromRupees(lo), hi === undefined ? undefined : fromRupees(hi))
  }

  const loVal = Math.min(Math.max(parse(text.lo) ?? lowBound, lowBound), highBound)
  const hiVal = Math.max(Math.min(parse(text.hi) ?? highBound, highBound), lowBound)
  const pct = (v: number) => (highBound === lowBound ? 0 : ((v - lowBound) / (highBound - lowBound)) * 100)

  return (
    <div>
      <div className="flex items-center gap-2">
        <NumberBox label="Minimum price" prefix="Rs" value={text.lo} placeholder={bounds ? lowBound.toLocaleString('en-US') : 'Min'} onChange={(lo) => commit({ ...text, lo })} />
        <span aria-hidden className="text-mist">–</span>
        <NumberBox label="Maximum price" prefix="Rs" value={text.hi} placeholder={bounds ? highBound.toLocaleString('en-US') : 'Max'} onChange={(hi) => commit({ ...text, hi })} />
      </div>
      {bounds && highBound > lowBound && (
        <div className="relative mx-2 mt-5 h-5">
          <div aria-hidden className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/10" />
          <div aria-hidden className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-gradient-to-r from-ember to-peach" style={{ left: `${pct(loVal)}%`, right: `${100 - pct(hiVal)}%` }} />
          <input
            type="range"
            aria-label="Minimum price slider"
            aria-valuetext={formatPKR(fromRupees(loVal))}
            min={lowBound}
            max={highBound}
            step={step}
            value={loVal}
            onChange={(e) => {
              const v = Math.min(Number(e.target.value), hiVal)
              commit({ ...text, lo: v <= lowBound ? '' : String(v) })
            }}
            className={thumb}
          />
          <input
            type="range"
            aria-label="Maximum price slider"
            aria-valuetext={formatPKR(fromRupees(hiVal))}
            min={lowBound}
            max={highBound}
            step={step}
            value={hiVal}
            onChange={(e) => {
              const v = Math.max(Number(e.target.value), loVal)
              commit({ ...text, hi: v >= highBound ? '' : String(v) })
            }}
            className={thumb}
          />
        </div>
      )}
      {bounds && (
        <p className="mt-3 flex justify-between font-mono text-[10px] text-mist">
          <span>{formatPKR(fromRupees(lowBound))}</span>
          <span>{formatPKR(fromRupees(highBound))}</span>
        </p>
      )}
    </div>
  )
}
