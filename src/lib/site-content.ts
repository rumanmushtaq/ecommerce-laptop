import { CONTENT_DEFAULTS, CONTENT_KEYS, readContent, type SiteContentMap } from '@/shared'
import { storeGet } from './store-api'

/**
 * Admin-edited website blocks (GET /store/content), for server components. Cached 60 s under the `store` tag
 * (POST /api/revalidate refreshes it at once). Each key is parsed on its own, so one broken block falls back to its
 * default while the rest stay; if the API can't be reached at all the whole site uses CONTENT_DEFAULTS.
 */
export async function getSiteContent(): Promise<SiteContentMap> {
  let raw: unknown
  try {
    raw = await storeGet<unknown>('/store/content')
  } catch {
    return CONTENT_DEFAULTS
  }
  const map = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  return Object.fromEntries(CONTENT_KEYS.map((key) => [key, readContent(key, map[key])])) as SiteContentMap
}
