import { ArrowLeft, CloudOff, SearchX } from 'lucide-react'
import Link from 'next/link'

export function Panel({ icon, title, body, children, testId }: { icon: React.ReactNode; title: string; body: string; children: React.ReactNode; testId: string }) {
  return (
    <div className="mx-auto flex min-h-[80svh] max-w-[620px] flex-col items-center justify-center section-pad pb-20 pt-32 text-center" data-testid={testId}>
      <div className="grid h-16 w-16 place-items-center rounded-full border border-fg/10 text-mist">{icon}</div>
      <h1 className="mt-6 font-serif text-[clamp(2.2rem,5vw,3.4rem)] italic leading-tight">{title}</h1>
      <p className="mt-3 max-w-[440px] leading-relaxed text-mist">{body}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
    </div>
  )
}

export const primary = 'inline-flex h-12 items-center gap-2 rounded-full bg-ember px-6 text-sm font-medium text-night transition-colors hover:bg-ember-hi'
export const ghost = 'inline-flex h-12 items-center gap-2 rounded-full border border-fg/15 px-6 text-sm text-bone/85 transition-colors hover:bg-fg/5'

/** 404: the product doesn't exist or isn't for sale any more. */
export function ProductNotFound() {
  return (
    <Panel icon={<SearchX className="h-6 w-6" />} title="This product has left the store" body="It may have sold out for good or moved. Everything we carry right now is one click away." testId="product-not-found">
      <Link href="/shop" className={primary}>
        Browse the store
      </Link>
      <Link href="/" className={ghost}>
        <ArrowLeft className="h-4 w-4" /> Back home
      </Link>
    </Panel>
  )
}

/** The API couldn't be reached: a calm message and a retry, never a crash. */
export function ProductUnavailable({ retryHref }: { retryHref: string }) {
  return (
    <Panel icon={<CloudOff className="h-6 w-6" />} title="We can't load this product right now" body="The store is taking a short break. Your bag is safe; please try again in a moment." testId="product-unavailable">
      {/* A plain link (full reload) so the server fetches the product again */}
      <a href={retryHref} className={primary}>
        Try again
      </a>
      <Link href="/" className={ghost}>
        <ArrowLeft className="h-4 w-4" /> Back home
      </Link>
    </Panel>
  )
}
