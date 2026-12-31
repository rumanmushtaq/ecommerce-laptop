'use client'

import { motion } from 'motion/react'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { scrollToId } from '../../lib/hooks'
import type { SiteContentMap } from '../../shared'
import { EASE } from '../ui/primitives'

type Announcement = SiteContentMap['announcement']

/** Pixels per second */
const SPEED: Record<Announcement['speed'], number> = { slow: 35, normal: 60, fast: 95 }

/** Black or white, whichever reads better on the bar's colour (WCAG relative luminance). */
function textOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#171512' : '#ffffff'
}

function Message({ text, target }: Announcement['messages'][number]) {
  const cls = 'flex h-9 items-center whitespace-nowrap underline-offset-4 hover:underline pointer-coarse:h-10'
  if (!target) return <span className="whitespace-nowrap">{text}</span>
  if (target.startsWith('tel:')) return <a href={target} className={cls}>{text}</a>
  if (target.startsWith('/')) return <Link href={target} prefetch={false} className={cls}>{text}</Link>
  // A landing-page section id: glide there on the home page, open the home page at it from anywhere else
  return (
    <a
      href={`/#${target}`}
      className={cls}
      onClick={(e) => {
        e.preventDefault()
        scrollToId(target)
      }}
    >
      {text}
    </a>
  )
}

/**
 * The moving strip at the very top of every page (admin → Content → Announcement bar). Pure CSS movement, so it costs
 * nothing per frame; it pauses under the mouse or keyboard focus and stands still for visitors who ask for less motion.
 * Folds away once the page scrolls.
 */
export function AnnouncementBar({ content }: { content: Announcement }) {
  const { messages, color, speed } = content
  // Rough width of one pass; repeated until it is wider than any screen, so the loop never shows a gap
  const width = messages.reduce((w, m) => w + m.text.length * 7.4 + 56, 0)
  const repeat = Math.max(1, Math.ceil(3200 / width))
  const pass = (hidden: boolean) =>
    Array.from({ length: repeat }, (_, r) => (
      <ul key={r} aria-hidden={hidden || r > 0 || undefined} inert={hidden || r > 0} className="flex shrink-0 items-center">
        {messages.map((m, i) => (
          <li key={i} data-testid={hidden || r > 0 ? undefined : 'announcement-item'} className="flex shrink-0 items-center">
            <Message {...m} />
            <span aria-hidden className="mx-6 h-1.5 w-1.5 rounded-full bg-current opacity-40" />
          </li>
        ))}
      </ul>
    ))
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.5, ease: EASE }}
      role="region"
      aria-label="Announcements"
      data-testid="announcement"
      className="announcement-bar overflow-hidden text-[13px] font-medium"
      style={{ backgroundColor: color, color: textOn(color), '--bar-time': `${Math.round((width * repeat) / SPEED[speed])}s` } as CSSProperties}
    >
      <div className="announcement-track flex h-9 w-max items-center pointer-coarse:h-10">
        {pass(false)}
        {pass(true)}
      </div>
    </motion.div>
  )
}
