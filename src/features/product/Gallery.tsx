'use client'

import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, ImageOff, Rotate3d, X } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useRef, useState } from 'react'
import { LazyImage } from '../../components/ui/LazyImage'
import { EASE } from '../../components/ui/primitives'
import { useWebGL } from '../../lib/hooks'
import type { Model3D } from './variants'

// Only downloaded (with three.js) when the shopper asks for the 3D view
const QuickViewScene = dynamic(() => import('../../components/three/QuickViewScene'), { ssr: false })

export interface GalleryImage {
  url: string
  alt: string
}

interface Props {
  images: GalleryImage[]
  /** Index the current variant wants shown */
  index: number
  onIndex: (i: number) => void
  name: string
  model: { kind: Model3D; variant: string; body: string } | null
}

export function Gallery({ images, index, onIndex, name, model }: Props) {
  const count = images.length
  const current = images[Math.min(index, count - 1)]
  const [show3d, setShow3d] = useState(false)
  const [ready3d, setReady3d] = useState(false)
  const webgl = useWebGL()
  const swipe = useRef<{ x: number; y: number } | null>(null)

  const go = (delta: number) => {
    if (count < 2) return
    onIndex((index + delta + count) % count)
  }

  return (
    <div className="min-w-0 lg:sticky lg:top-28">
      <div
        role="region"
        aria-roledescription="carousel"
        aria-label={`${name} photos`}
        tabIndex={0}
        onKeyDown={(e) => {
          if (show3d) return
          if (e.key === 'ArrowRight') {
            e.preventDefault()
            go(1)
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault()
            go(-1)
          }
        }}
        onPointerDown={(e) => {
          if (!show3d) swipe.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerUp={(e) => {
          const s = swipe.current
          swipe.current = null
          if (!s) return
          const dx = e.clientX - s.x
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s.y)) go(dx < 0 ? 1 : -1)
        }}
        onPointerCancel={() => (swipe.current = null)}
        className="group relative aspect-[4/3] touch-pan-y select-none overflow-hidden rounded-[28px] border border-fg/[0.07] bg-[radial-gradient(90%_70%_at_50%_30%,rgba(255,122,26,0.16),transparent_70%),linear-gradient(180deg,var(--card-top),var(--card-bot))] outline-none focus-visible:ring-2 focus-visible:ring-ember-fg"
        data-testid="gallery"
      >
        <span aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.18] [background-image:radial-gradient(color-mix(in_srgb,var(--c-fg)_55%,transparent)_1px,transparent_1px)] [background-size:14px_14px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
        {show3d && model ? (
          <div className="absolute inset-0" data-testid="viewer-3d">
            {webgl ? (
              <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: ready3d ? 1 : 0 }} transition={{ duration: 0.6 }}>
                <QuickViewScene model={model.kind} variant={model.variant} body={model.body} reduced={false} onReady={() => setReady3d(true)} />
              </motion.div>
            ) : (
              <p className="absolute inset-0 grid place-items-center px-8 text-center text-sm text-mist">3D needs WebGL, which this browser has switched off. The photos show every angle.</p>
            )}
            <button
              onClick={() => {
                setShow3d(false)
                setReady3d(false)
              }}
              className="glass absolute right-4 top-4 flex h-10 items-center gap-2 rounded-full px-4 text-xs"
            >
              <X className="h-4 w-4" /> Back to photos
            </button>
          </div>
        ) : current ? (
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={current.url}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.02 }}
              transition={{ duration: 0.45, ease: EASE }}
              className="absolute inset-[6%]"
            >
              {/* A plain eager <img>: the server-rendered hero photo may finish loading before hydration, which a
                  fade-in-on-load image would miss and leave blurred */}
              <img
                src={current.url}
                srcSet={current.url.startsWith('/renders/') && current.url.endsWith('.webp') ? `${current.url.replace(/\.webp$/, '-800.webp')} 800w, ${current.url} 1400w` : undefined}
                sizes="(min-width: 1024px) 55vw, 94vw"
                alt={current.alt}
                fetchPriority="high"
                decoding="async"
                draggable={false}
                className="h-full w-full object-contain drop-shadow-[0_30px_40px_color-mix(in_srgb,var(--shade)_55%,transparent)]"
              />
            </motion.div>
          </AnimatePresence>
        ) : (
          <div className="absolute inset-0 grid place-items-center text-mist">
            <ImageOff className="h-8 w-8" aria-label="No photo yet" />
          </div>
        )}

        {!show3d && count > 1 && (
          <>
            <button onClick={() => go(-1)} aria-label="Previous photo" className="glass absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 max-lg:opacity-100">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button onClick={() => go(1)} aria-label="Next photo" className="glass absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 max-lg:opacity-100">
              <ChevronRight className="h-5 w-5" />
            </button>
            <p className="absolute bottom-4 left-4 rounded-full bg-ink/70 px-2.5 py-1 font-mono text-[10px] text-bone/80 backdrop-blur" aria-live="polite">
              {index + 1} / {count}
            </p>
          </>
        )}
        {!show3d && model && (
          <button onClick={() => setShow3d(true)} className="glass absolute bottom-4 right-4 flex h-10 items-center gap-2 rounded-full px-4 text-xs font-medium" data-cursor="hover">
            <Rotate3d className="h-4 w-4 text-ember-fg" /> View in 3D
          </button>
        )}
      </div>

      {count > 1 && (
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Choose a photo">
          {images.map((img, i) => (
            <button
              key={img.url}
              role="tab"
              aria-selected={i === index && !show3d}
              aria-label={`Show photo ${i + 1} of ${count}`}
              onClick={() => {
                setShow3d(false)
                onIndex(i)
              }}
              className={`relative h-[72px] w-24 shrink-0 overflow-hidden rounded-2xl border bg-fg/[0.03] transition-colors ${i === index && !show3d ? 'border-ember' : 'border-fg/[0.07] hover:border-fg/20'}`}
              data-testid="gallery-thumb"
            >
              <LazyImage src={img.url} alt="" sizes="96px" className="absolute inset-1.5" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
