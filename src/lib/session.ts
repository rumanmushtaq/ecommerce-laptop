'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { create } from 'zustand'
import type {
  ChangePasswordInput,
  CustomerProfileInput,
  CustomerRegisterInput,
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
  SessionCustomer,
  VerifyEmailInput,
} from '@/shared'
import { apiFetch, isApiError, setSessionLostHandler } from './api'
import { mayHaveSession } from './session-hint'

/* ------------------------------------------------------------------ */
/* Session store                                                       */
/* ------------------------------------------------------------------ */

export type SessionStatus = 'unknown' | 'signedIn' | 'signedOut'

interface SessionState {
  customer: SessionCustomer | null
  /** 'unknown' until /account/me answers (or when the API cannot be reached). */
  status: SessionStatus
  setCustomer: (customer: SessionCustomer | null) => void
  signOut: () => void
}

export const useSessionCustomer = create<SessionState>()((set) => ({
  customer: null,
  status: 'unknown',
  setCustomer: (customer) => set({ customer, status: customer ? 'signedIn' : 'signedOut' }),
  signOut: () => set({ customer: null, status: 'signedOut' }),
}))

export const ME_KEY = ['account', 'me'] as const

// A refresh that fails means the session is gone everywhere.
setSessionLostHandler(() => useSessionCustomer.getState().signOut())

export const firstName = (c: Pick<SessionCustomer, 'name'> | null | undefined) => c?.name.trim().split(/\s+/)[0] ?? ''

/** "+923001234567" → "0300 1234567" (the way Pakistani shoppers write their number). */
export function formatPhone(phone: string) {
  const m = /^\+92(\d{3})(\d{7})$/.exec(phone)
  return m ? `0${m[1]} ${m[2]}` : phone
}

/* ------------------------------------------------------------------ */
/* Queries                                                             */
/* ------------------------------------------------------------------ */

/**
 * The signed-in shopper. A 401 is a normal answer ("signed out"), not an error.
 * Runs after hydration only, so it never holds up the first paint. A browser with no session cookie at all
 * (see session-hint.ts) is signed out without asking the API.
 */
export function useMe() {
  const setCustomer = useSessionCustomer((s) => s.setCustomer)
  const query = useQuery({
    queryKey: ME_KEY,
    queryFn: async ({ signal }) => {
      if (!mayHaveSession()) return null
      try {
        return await apiFetch<SessionCustomer>('/account/me', { signal })
      } catch (e) {
        if (isApiError(e) && e.status === 401) return null
        throw e
      }
    },
    // Only an unreachable API is worth one more try; anything else is a real answer.
    retry: (count, e) => count < 1 && isApiError(e) && e.unavailable,
    // Every component that shows the shopper calls useMe; one answer serves them all (sign-in, sign-out and
    // profile edits write the cache directly)
    staleTime: 60_000,
  })
  useEffect(() => {
    if (query.data !== undefined) setCustomer(query.data)
  }, [query.data, setCustomer])
  return query
}

/* ------------------------------------------------------------------ */
/* Mutations                                                           */
/* ------------------------------------------------------------------ */

function useSetSession() {
  const qc = useQueryClient()
  const setCustomer = useSessionCustomer((s) => s.setCustomer)
  return (customer: SessionCustomer | null) => {
    qc.setQueryData(ME_KEY, customer)
    setCustomer(customer)
  }
}

export function useLogin() {
  const setSession = useSetSession()
  return useMutation({
    mutationFn: (input: LoginInput) => apiFetch<SessionCustomer>('/account/login', { method: 'POST', body: input }),
    onSuccess: setSession,
  })
}

export function useRegister() {
  const setSession = useSetSession()
  return useMutation({
    mutationFn: (input: CustomerRegisterInput) => apiFetch<SessionCustomer>('/account/register', { method: 'POST', body: input }),
    onSuccess: setSession,
  })
}

export function useLogout() {
  const setSession = useSetSession()
  return useMutation({
    mutationFn: () => apiFetch<void>('/account/logout', { method: 'POST' }),
    // Signed out locally even if the API could not be reached
    onSettled: () => setSession(null),
  })
}

export function useUpdateProfile() {
  const setSession = useSetSession()
  return useMutation({
    mutationFn: (input: CustomerProfileInput) => apiFetch<SessionCustomer>('/account/me', { method: 'PATCH', body: input }),
    onSuccess: setSession,
  })
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: ChangePasswordInput) => apiFetch<void>('/account/change-password', { method: 'POST', body: input }),
  })
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (input: ForgotPasswordInput) => apiFetch<void>('/account/forgot-password', { method: 'POST', body: input }),
  })
}

export function useResetPassword() {
  const setSession = useSetSession()
  return useMutation({
    mutationFn: (input: ResetPasswordInput) => apiFetch<void>('/account/reset-password', { method: 'POST', body: input }),
    // Every session of that shopper is revoked by the API
    onSuccess: () => setSession(null),
  })
}

export function useVerifyEmail() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: VerifyEmailInput) => apiFetch<SessionCustomer>('/account/verify-email', { method: 'POST', body: input }),
    // Works signed out too, so only refresh the session we have rather than adopting the returned shopper
    onSuccess: () => qc.invalidateQueries({ queryKey: ME_KEY }),
  })
}

export function useResendVerification() {
  return useMutation({
    mutationFn: () => apiFetch<void>('/account/resend-verification', { method: 'POST' }),
  })
}
