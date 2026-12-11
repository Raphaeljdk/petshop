'use client'
import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/providers/AuthProvider'
import { ANDRE_OPERATIONS_EMAIL, ALEKSANDER_OPERATIONS_EMAIL } from '@/lib/operational-access'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export default function AtivarEquipePage() {
  const { cadastrar } = useAuth()
  const router = useRouter()
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [convite, setConvite] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    const requested = (fragment.get('email') || new URLSearchParams(window.location.search).get('email') || '').trim().toLowerCase()
    const code = fragment.get('convite')
    setEmail(requested)
    if (code && /^[a-f0-9]{64}$/i.test(code)) setConvite(code)
    if (requested === ANDRE_OPERATIONS_EMAIL) setNome('André')
    if (requested === ALEKSANDER_OPERATIONS_EMAIL) setNome('Aleksander')
    if (fragment.has('convite')) window.history.replaceState(null, '', window.location.pathname)

  }, [])

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      await cadastrar({ nome, email, senha, confirmarSenha, convite, role: 'ADMIN' })
      // O servidor valida o convite e define o perfil, independentemente do formulário.
      router.replace('/')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível ativar a conta.')
    } finally { setBusy(false) }
  }

  return <main className="min-h-dvh bg-background px-4 py-12">
    <div className="mx-auto max-w-md space-y-6 rounded-2xl border bg-card p-6 shadow-sm">
      <div>
        <h1 className="text-xl font-semibold">Ativar acesso da equipe</h1>
        <p className="mt-2 text-sm text-muted-foreground">Matilha Prado · Crie sua senha. O acesso será limitado ao perfil definido pela administração no convite.</p>
      </div>
      <form onSubmit={enviar} className="space-y-3">
        <label className="block text-sm font-medium">E-mail autorizado
          <Input className="mt-1" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} />

        </label>
        <label className="block text-sm font-medium">Nome<Input className="mt-1" required minLength={3} value={nome} onChange={e=>setNome(e.target.value)} /></label>
        <label className="block text-sm font-medium">Senha (mínimo 10 caracteres, letra e número)<Input className="mt-1" required type="password" autoComplete="new-password" minLength={10} value={senha} onChange={e=>setSenha(e.target.value)} /></label>
        <label className="block text-sm font-medium">Confirmar senha<Input className="mt-1" required type="password" autoComplete="new-password" value={confirmarSenha} onChange={e=>setConfirmarSenha(e.target.value)} /></label>
        <label className="block text-sm font-medium">Código do convite (64 caracteres)<Input className="mt-1 font-mono" required minLength={64} maxLength={64} value={convite} onChange={e=>setConvite(e.target.value)} /></label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Ativando...' : 'Ativar minha conta'}</Button>
      </form>
      <p className="text-xs text-muted-foreground">A administração gera um convite individual para cada e-mail em Equipe e convites. Cada profissional define a própria senha.</p>
      <Link href="/login" className="block text-center text-sm text-primary hover:underline">Já tenho acesso · entrar</Link>
    </div>
  </main>
}
