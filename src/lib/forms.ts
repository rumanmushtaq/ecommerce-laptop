import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { friendlyMessage, isApiError } from './api'

/**
 * Puts an API error onto the form: each `fields` entry on its input, anything else as the form-level message
 * (shown by <FormAlert> from `errors.root.server`). `codeFields` maps codes to a field when the API sends no `fields`.
 */
export function applyServerError<T extends FieldValues>(
  e: unknown,
  setError: UseFormSetError<T>,
  known: readonly Path<T>[],
  codeFields: Record<string, Path<T>> = {},
) {
  let placed = false
  if (isApiError(e)) {
    for (const [key, message] of Object.entries(e.fields ?? {})) {
      if ((known as readonly string[]).includes(key)) {
        setError(key as Path<T>, { type: 'server', message }, { shouldFocus: !placed })
        placed = true
      }
    }
    const byCode = codeFields[e.code]
    if (!placed && byCode) {
      setError(byCode, { type: 'server', message: e.message }, { shouldFocus: true })
      placed = true
    }
  }
  if (!placed) setError('root.server', { type: 'server', message: friendlyMessage(e) })
}
