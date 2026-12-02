'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { z } from 'zod'
import { apiFetch, isApiError } from '@/lib/api'
import type { returnRequestSchema, ReturnStatus, TrackingView } from '@/shared'

export const trackKey = (number: string, phone: string) => ['track', number, phone] as const

/** Public order tracking by number + phone (GET /track). A 404 means "no order with that number and phone". */
export function useTrack(query: { number: string; phone: string } | null) {
  return useQuery({
    queryKey: trackKey(query?.number ?? '', query?.phone ?? ''),
    queryFn: ({ signal }) =>
      apiFetch<TrackingView>(`/track?${new URLSearchParams({ number: query!.number, phone: query!.phone })}`, { signal }),
    enabled: !!query,
    staleTime: 15_000,
    retry: (count, e) => count < 1 && isApiError(e) && e.unavailable,
  })
}

export type ReturnRequest = z.output<typeof returnRequestSchema>

/** POST /returns, then refreshes whichever view of the order is on screen. */
export function useRequestReturn() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: ReturnRequest) => apiFetch<{ id: string; status: ReturnStatus }>('/returns', { method: 'POST', body }),
    onSuccess: (_r, { number }) => {
      void qc.invalidateQueries({ queryKey: ['track', number] })
      void qc.invalidateQueries({ queryKey: ['account', 'orders'] })
    },
  })
}
