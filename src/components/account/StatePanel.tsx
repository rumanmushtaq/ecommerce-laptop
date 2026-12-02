'use client'

import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { EASE } from '../ui/primitives'

/** Icon + message block used for success / expired / unavailable states inside an auth card. */
export function StatePanel({
  icon,
  tone = 'ember',
  children,
  actions,
  testId,
}: {
  icon: ReactNode
  tone?: 'ember' | 'muted'
  children: ReactNode
  actions?: ReactNode
  testId?: string
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: EASE }}
      className="space-y-5"
      role="status"
      data-testid={testId}
    >
      <span
        className={`grid h-14 w-14 place-items-center rounded-2xl border ${
          tone === 'ember' ? 'border-ember/30 bg-ember/10 text-ember' : 'border-white/10 bg-white/[0.04] text-bone/80'
        }`}
      >
        {icon}
      </span>
      <div className="space-y-2 text-[15px] leading-relaxed text-bone/90">{children}</div>
      {actions && <div className="flex flex-col gap-3 pt-1 sm:flex-row">{actions}</div>}
    </motion.div>
  )
}
