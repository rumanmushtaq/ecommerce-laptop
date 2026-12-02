'use client'

import { CloudOff, Loader2, RotateCcw, SearchX } from 'lucide-react'

export function EmptyState({ noun, query, canClear, onClear }: { noun: string; query?: string; canClear: boolean; onClear: () => void }) {
  return (
    <div data-testid="empty-state" className="flex flex-col items-center rounded-[28px] border border-white/[0.07] bg-white/[0.02] px-6 py-16 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.04]">
        <SearchX className="h-6 w-6 text-ember" aria-hidden />
      </span>
      <h2 className="mt-5 text-xl font-medium tracking-tight">
        No {noun} match{query ? ` “${query}”` : ''}
      </h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-mist">
        {canClear ? 'Try removing a filter or two — or start fresh.' : 'Try a different word, or browse everything we stock.'}
      </p>
      {canClear && (
        <button type="button" onClick={onClear} className="mt-6 h-11 rounded-full bg-bone px-6 text-sm font-medium text-ink transition-colors hover:bg-ember">
          Clear filters
        </button>
      )}
    </div>
  )
}

export function ErrorState({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <div data-testid="error-state" role="alert" className="flex flex-col items-center rounded-[28px] border border-white/[0.07] bg-white/[0.02] px-6 py-16 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.04]">
        <CloudOff className="h-6 w-6 text-mist" aria-hidden />
      </span>
      <h2 className="mt-5 text-xl font-medium tracking-tight">The store is taking a short break</h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-mist">We can&apos;t load products right now. Your filters are saved in the address bar — try again in a moment.</p>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="mt-6 inline-flex h-11 items-center gap-2 rounded-full border border-white/15 px-6 text-sm text-bone transition-colors hover:bg-white/10 disabled:opacity-60"
      >
        {retrying ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RotateCcw className="h-4 w-4" aria-hidden />}
        Try again
      </button>
    </div>
  )
}
