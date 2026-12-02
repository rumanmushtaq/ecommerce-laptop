'use client'

import { Check, CircleSlash, PackageCheck, RotateCcw } from 'lucide-react'
import { ORDER_PROGRESS, ORDER_STATUS_LABELS, type OrderStatus, type TrackingView } from '@/shared'
import { formatDateTime } from '@/features/orders/ui'

type StepState = 'done' | 'current' | 'upcoming' | 'cancelled' | 'returned'

interface Step {
  status: OrderStatus
  state: StepState
  at: string | null
  notes: string[]
}

const HINTS: Partial<Record<OrderStatus, string>> = {
  PENDING: 'We have your order.',
  CONFIRMED: 'We called and confirmed it with you.',
  PACKED: 'Checked, sealed and ready for the courier.',
  SHIPPED: 'With the courier and on its way.',
  OUT_FOR_DELIVERY: 'The rider is heading to you today.',
  DELIVERED: 'Paid and in your hands.',
}

/** Steps for the progress line: the happy path, cut short with a clear end when cancelled, extended when returned. */
export function buildSteps(view: Pick<TrackingView, 'status' | 'events'>): Step[] {
  const firstAt = (s: OrderStatus) => view.events.find((e) => e.status === s)?.at ?? null
  // Notes that only repeat the step's name ("Order placed") add nothing
  const notesFor = (s: OrderStatus) => view.events.filter((e) => e.status === s && e.note && e.note !== ORDER_STATUS_LABELS[s]).map((e) => e.note as string)

  if (view.status === 'CANCELLED') {
    // Whatever the order reached before it was cancelled, then the cancellation
    const reached = ORDER_PROGRESS.filter((s) => s !== 'PENDING' && firstAt(s))
    return [
      { status: 'PENDING', state: 'done', at: firstAt('PENDING'), notes: notesFor('PENDING') },
      ...reached.map((s) => ({ status: s, state: 'done' as const, at: firstAt(s), notes: notesFor(s) })),
      { status: 'CANCELLED', state: 'cancelled', at: firstAt('CANCELLED'), notes: notesFor('CANCELLED') },
    ]
  }

  const current = view.status === 'RETURNED' ? ORDER_PROGRESS.length : ORDER_PROGRESS.indexOf(view.status)
  const steps: Step[] = ORDER_PROGRESS.map((s, i) => ({
    status: s,
    state: i < current || (i === current && s === 'DELIVERED') ? 'done' : i === current ? 'current' : 'upcoming',
    at: firstAt(s),
    notes: notesFor(s),
  }))
  if (view.status === 'RETURNED') steps.push({ status: 'RETURNED', state: 'returned', at: firstAt('RETURNED'), notes: notesFor('RETURNED') })
  return steps
}

const DOT: Record<StepState, string> = {
  done: 'border-ember bg-ember text-ink',
  current: 'border-ember bg-ink text-ember shadow-[0_0_0_5px_rgba(255,122,26,0.15)]',
  upcoming: 'border-white/15 bg-ink text-mist/60',
  cancelled: 'border-[#ff7a59] bg-[#ff7a59]/15 text-[#ff9a6b]',
  returned: 'border-white/30 bg-white/10 text-bone',
}

export function Timeline({ view }: { view: Pick<TrackingView, 'status' | 'events'> }) {
  const steps = buildSteps(view)
  return (
    <ol className="relative" aria-label="Order progress" data-testid="timeline">
      {steps.map((step, i) => {
        const last = i === steps.length - 1
        const lineDone = step.state === 'done' && steps[i + 1] && steps[i + 1].state !== 'upcoming'
        return (
          <li
            key={step.status}
            className="relative flex gap-4 pb-7 last:pb-0"
            data-testid="timeline-step"
            data-status={step.status}
            data-state={step.state}
            aria-current={step.state === 'current' ? 'step' : undefined}
          >
            {!last && <span aria-hidden className={`absolute left-[13px] top-8 bottom-1 w-px ${lineDone ? 'bg-ember/60' : 'bg-white/10'}`} />}
            <span className={`relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 ${DOT[step.state]}`}>
              {step.state === 'done' ? (
                step.status === 'DELIVERED' ? <PackageCheck className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" strokeWidth={3} />
              ) : step.state === 'cancelled' ? (
                <CircleSlash className="h-3.5 w-3.5" />
              ) : step.state === 'returned' ? (
                <RotateCcw className="h-3.5 w-3.5" />
              ) : (
                <span className={`h-2 w-2 rounded-full ${step.state === 'current' ? 'animate-pulse bg-ember' : 'bg-white/20'}`} />
              )}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={`text-[14.5px] font-medium ${step.state === 'upcoming' ? 'text-mist' : step.state === 'cancelled' ? 'text-[#ffb59c]' : 'text-bone'}`}>
                {ORDER_STATUS_LABELS[step.status]}
                <span className="sr-only">{step.state === 'done' ? ' (done)' : step.state === 'current' ? ' (current step)' : step.state === 'upcoming' ? ' (not yet)' : ''}</span>
              </p>
              {step.at ? (
                <p className="mt-0.5 font-mono text-[12px] text-mist" data-testid="timeline-date">
                  {formatDateTime(step.at)}
                </p>
              ) : (
                step.state !== 'cancelled' && step.state !== 'returned' && HINTS[step.status] && <p className="mt-0.5 text-[12.5px] text-mist/70">{HINTS[step.status]}</p>
              )}
              {step.notes.map((n, j) => (
                <p key={j} className="mt-1 text-[13px] leading-snug text-bone/75">
                  {n}
                </p>
              ))}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
