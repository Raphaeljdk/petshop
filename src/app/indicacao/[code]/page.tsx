import { notFound } from 'next/navigation'
import { getClienteLogado } from '@/lib/auth-helpers'
import { db } from '@/lib/db'
import { ReferralInvite } from '@/components/cliente-portal/ReferralInvite'
export const metadata = {
  title: 'Convite | Matilha Prado',
  robots: { index: false, follow: false },
}
export default async function Page({
  params,
}: {
  params: Promise<{ code: string }>
}) {
  const code = (await params).code.toUpperCase()
  if (
    !/^MP[A-F0-9]{14}$/.test(code) ||
    !(await db.portalReferral.count({ where: { code } }))
  )
    notFound()
  return <ReferralInvite code={code} signedIn={!!(await getClienteLogado())} />
}
