'use client'
import Link from 'next/link'
import { rememberIntent } from '@/lib/storefront-intent'
export function ReferralInvite({
  code,
  signedIn,
}: {
  code: string
  signedIn: boolean
}) {
  const remember = () => rememberIntent({ destination: 'indicacao', id: code })
  return (
    <main className="mx-auto max-w-md p-6 pt-16 space-y-5">
      <img
        width={60}
        height={78}
        src="/images/vitrine/logo-oficial.webp"
        alt="Matilha Prado"
      />
      <h1 className="text-3xl font-bold">Seu convite para a Matilha</h1>
      <p>
        Use o código <strong>{code}</strong> no seu perfil antes da primeira
        compra. Você confirma a indicação ao entrar.
      </p>
      <Link
        className="block rounded-xl bg-primary p-3 text-center text-primary-foreground"
        onClick={remember}
        href={signedIn ? '/' : '/cadastro'}
      >
        {signedIn ? 'Abrir meu convite' : 'Criar minha conta'}
      </Link>
      {!signedIn && (
        <Link
          className="block p-2 text-center underline"
          href="/login"
          onClick={remember}
        >
          Já tenho conta
        </Link>
      )}
    </main>
  )
}
