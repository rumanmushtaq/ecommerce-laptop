import type { Metadata } from 'next'
import { RegisterForm } from '../../../components/account/RegisterForm'
import { safeNext } from '../../../lib/redirect'

export const metadata: Metadata = { title: 'Create account' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function RegisterPage({ searchParams }: Props) {
  const { next, email, name } = await searchParams
  // The order confirmation page links here with the guest's email and name filled in
  const text = (v: string | string[] | undefined, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined)
  return <RegisterForm next={safeNext(next)} prefill={{ email: text(email, 254), name: text(name, 80) }} />
}
