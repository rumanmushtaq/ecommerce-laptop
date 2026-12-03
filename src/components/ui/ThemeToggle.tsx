'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../../lib/theme'

/**
 * Sun / moon switch. Which icon shows is decided by CSS from <html data-theme>, so the right one is on screen from the
 * first paint; aria-pressed follows the store once the client has read the theme.
 */
export function ThemeToggle({ className = '', withLabel = false }: { className?: string; withLabel?: boolean }) {
  const theme = useTheme((s) => s.theme)
  const toggle = useTheme((s) => s.toggle)
  const ready = useTheme((s) => s.ready)
  const dark = theme === 'dark'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Dark mode"
      aria-pressed={dark}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      data-testid="theme-toggle"
      data-theme-ready={ready || undefined}
      data-cursor="hover"
      className={className}
    >
      {/* Shows the mode a click switches to */}
      <Sun aria-hidden className="theme-icon-sun h-[18px] w-[18px]" />
      <Moon aria-hidden className="theme-icon-moon h-[18px] w-[18px]" />
      {withLabel && (
        <span>
          <span className="theme-icon-sun">Light mode</span>
          <span className="theme-icon-moon">Dark mode</span>
        </span>
      )}
    </button>
  )
}
