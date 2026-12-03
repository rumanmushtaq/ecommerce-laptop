/**
 * GET /store/content for the mock store server (e2e/mocks/store-server.ts), plus test controls:
 *   PUT    /__mock/content  { body: unknown, status?: number }  → GET /store/content answers that (any JSON, even broken)
 *   DELETE /__mock/content                                       → back to CONTENT_DEFAULTS
 * The site caches the content for 60 s under the `store` tag, so after a change specs POST /api/revalidate on the site.
 */
import { CONTENT_DEFAULTS } from '../../src/shared/schemas/content'

export interface ContentState {
  status: number
  body: unknown
}

export const createContentState = (): ContentState => ({ status: 200, body: CONTENT_DEFAULTS })

export function handleContentRequest(state: ContentState, method: string, path: string, body: unknown): { status: number; body?: unknown } | null {
  if (method === 'GET' && path === '/store/content') return { status: state.status, body: state.body }
  if (path === '/__mock/content' && method === 'PUT') {
    const next = (body ?? {}) as Partial<ContentState>
    state.status = next.status ?? 200
    state.body = next.body
    return { status: 204 }
  }
  if (path === '/__mock/content' && method === 'DELETE') {
    Object.assign(state, createContentState())
    return { status: 204 }
  }
  return null
}
