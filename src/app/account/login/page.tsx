import type { Metadata } from 'next'
import { LoginForm } from '../../../components/account/LoginForm'
import { safeNext } from '../../../lib/redirect'

export const metadata: Metadata = { title: 'Sign in' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function LoginPage({ searchParams }: Props) {
  const { next } = await searchParams
  return <LoginForm next={safeNext(next)} />
}
