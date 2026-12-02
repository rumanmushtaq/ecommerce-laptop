import type { Metadata } from 'next'
import { RegisterForm } from '../../../components/account/RegisterForm'
import { safeNext } from '../../../lib/redirect'

export const metadata: Metadata = { title: 'Create account' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function RegisterPage({ searchParams }: Props) {
  const { next } = await searchParams
  return <RegisterForm next={safeNext(next)} />
}
