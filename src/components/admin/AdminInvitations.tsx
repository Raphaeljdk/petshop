'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Check, Copy, KeyRound, Loader2, Mail, Plus, RefreshCw, ShieldCheck, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { emailSchema } from '@/lib/auth-validation'
import { isOperationalEmail, roleForTeamInvitation, type TeamInviteProfile } from '@/lib/operational-access'

type InviteRole = 'KANBAN' | 'ADMIN' | 'CONTADOR'
const roles: Record<InviteRole, string> = { KANBAN: 'Equipe / funcionário', ADMIN: 'Administrador', CONTADOR: 'Contador' }
interface Invitation { role: InviteRole; id: string; email: string; expiresAt: string; usedAt: string | null; revokedAt: string | null; createdAt: string }
interface IssuedCode { role: InviteRole; email: string; code: string; expiresAt: string }

function statusOf(invitation: Invitation) {
  if (invitation.usedAt) return 'Utilizado'
  if (invitation.revokedAt) return 'Revogado'
  if (new Date(invitation.expiresAt).getTime() <= Date.now()) return 'Expirado'
  return 'Pendente'
}
const date = (value: string) => new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function AdminInvitations() {
  const [items, setItems] = useState<Invitation[]>([])
  const [email, setEmail] = useState('')
  const [perfil, setPerfil] = useState<TeamInviteProfile>('equipe')
  const [emailConfigured, setEmailConfigured] = useState(false)
  const [enviarEmail, setEnviarEmail] = useState(true)
  const acessoOperacional = isOperationalEmail(email)
  const [issued, setIssued] = useState<IssuedCode | null>(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revoking, setRevoking] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/convites', { cache: 'no-store', credentials: 'same-origin' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Não foi possível carregar os convites.')
      setItems(data.invitations)
      setEmailConfigured(Boolean(data.emailConfigured))
    } catch (error) { setError(error instanceof Error ? error.message : 'Falha ao carregar os convites.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const parsed = emailSchema.safeParse(email)
    if (!parsed.success) { setError('Informe um e-mail válido.'); return }
    if (perfil === 'administrador' && !window.confirm('Este convite concederá acesso administrativo completo. Confirma?')) return
    setBusy(true)
    setError('')
    setNotice('')
    setCopied(false)
    try {
      const res = await fetch('/api/admin/convites', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: parsed.data, perfil, enviarEmail }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Não foi possível gerar o convite.')
      setIssued({ role: data.invitation.role, email: data.invitation.email, expiresAt: data.invitation.expiresAt, code: data.code })
      setNotice(data.emailStatus === 'aceito' ? 'Convite aceito pelo serviço de e-mail. A entrega na caixa de entrada ainda depende do provedor.' : data.emailStatus === 'manual' ? 'Envio de e-mail não configurado. Copie o link individual abaixo.' : data.emailStatus === 'nao_confirmado' ? 'O envio não foi confirmado. Copie o mesmo convite abaixo para compartilhar em particular.' : 'Convite gerado para compartilhamento privado.')
      setEmail('')
      setPerfil('equipe')
      await load()
    } catch (error) { setError(error instanceof Error ? error.message : 'Não foi possível gerar o convite.') }
    finally { setBusy(false) }
  }
  async function revoke(id: string) {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/admin/convites?id=' + encodeURIComponent(id), { method: 'DELETE', credentials: 'same-origin' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Não foi possível revogar o convite.')
      setRevoking(null)
      setIssued(null)
      setNotice('Convite revogado. O código não pode mais ser usado.')
      await load()
    } catch (error) { setError(error instanceof Error ? error.message : 'Falha ao revogar.') }
    finally { setBusy(false) }
  }
  async function copy() {
    if (!issued) return
    try {
      await navigator.clipboard.writeText('Ativar acesso — Matilha Prado (' + roles[issued.role] + ')\n' + window.location.origin + '/ativar-equipe#' + new URLSearchParams({ email: issued.email, convite: issued.code }).toString() + '\nVálido até: ' + date(issued.expiresAt))

      setCopied(true)
    } catch { setError('Não foi possível copiar automaticamente. Selecione e copie o código abaixo.') }
  }

  return <section className="mx-auto max-w-4xl space-y-6">
    <div>
      <p className="eyebrow mb-3 text-primary">Gerenciamento de acesso</p>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Equipe e convites</h1>
      <p className="mt-2 text-sm text-muted-foreground">Convide funcionários, administradores ou contadores com um perfil explícito e um código individual.</p>
    </div>
    {error && <div role="alert" className="rounded-xl border border-destructive/25 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
    {notice && <p role="status" className="rounded-xl bg-teal-50 p-4 text-sm text-teal-800 dark:bg-teal-950 dark:text-teal-200">{notice}</p>}
    <div className="rounded-2xl border bg-card p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="rounded-xl bg-muted p-3 text-primary"><ShieldCheck className="size-5" /></span>
        <div><h2 className="font-semibold">Novo acesso de equipe</h2><p className="mt-1 text-sm leading-relaxed text-muted-foreground">Equipe é o perfil padrão e não concede acesso administrativo. Somente a opção Administrador libera todas as funções. Os convites expiram em 48 horas.</p></div>
      </div>
      <form onSubmit={create} className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1"><label htmlFor="invite-email" className="mb-2 block text-sm font-medium">E-mail da pessoa autorizada</label>
          <div className="relative"><Mail className="absolute left-3 top-3 size-4 text-muted-foreground" /><Input id="invite-email" name="email" type="email" required maxLength={254} value={email}
            disabled={busy} onChange={event => {setEmail(event.target.value); if (roleForTeamInvitation(event.target.value) === 'KANBAN' && perfil === 'administrador') setPerfil('equipe')}} placeholder="pessoa@exemplo.com" className="h-10 pl-10" /></div>
        </div>
        <div><label htmlFor="invite-perfil" className="mb-2 block text-sm font-medium">Perfil de acesso</label><select id="invite-perfil" className="h-10 rounded-md border bg-background px-3 text-sm w-full" value={perfil} onChange={e=>setPerfil(e.target.value as TeamInviteProfile)}><option value="equipe">Equipe / funcionário</option><option value="administrador" disabled={roleForTeamInvitation(email) === 'KANBAN'}>Administrador (acesso total)</option><option value="contador">Contador (somente consulta)</option></select></div>
        <Button type="submit" disabled={busy || !!issued} className="h-10">{busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}{enviarEmail ? 'Gerar e enviar convite' : 'Gerar convite'}</Button>
      </form>
      <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={enviarEmail} onChange={e=>setEnviarEmail(e.target.checked)} /> Enviar convite por e-mail</label>
      {enviarEmail && !emailConfigured && <p className="mt-2 text-xs text-muted-foreground">Se o envio não estiver configurado, o link continuará disponível para copiar.</p>}
      {perfil === 'administrador' && <p className="mt-3 text-sm font-medium text-destructive">Acesso total: estoque, vendas, financeiro, fiscal, dados de clientes e equipe.</p>}
      {perfil === 'equipe' && !acessoOperacional && <p className="mt-3 text-sm text-muted-foreground">Acesso restrito ao Kanban, sem acesso ao painel administrativo.</p>}
      {perfil === 'contador' && <p className="mt-3 text-sm text-muted-foreground">Acesso exclusivo aos relatórios contábeis e XMLs. Não altera vendas nem notas.</p>}
      {perfil === 'equipe' && acessoOperacional && <p className="mt-3 text-sm font-medium text-teal-700 dark:text-teal-300">Perfil operacional: Kanban, banhos, própria agenda e entregas, sem poderes administrativos.</p>}
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Ao gerar outro convite para o mesmo e-mail, o anterior é revogado. Convites antigos de equipe ainda não utilizados também ficam restritos ao perfil de funcionário.</p>
    </div>
    {issued && <div className="rounded-2xl border border-teal-600/30 bg-teal-50 p-5 dark:bg-teal-950/30">
      <h2 className="flex items-center gap-2 font-semibold"><KeyRound className="size-4" />Convite pronto</h2>
      <p className="my-3 break-words text-sm">Para <strong>{issued.email}</strong> · {roles[issued.role]}. Válido até {date(issued.expiresAt)}.</p>
      <label htmlFor="invite-code" className="sr-only">Código gerado</label>
      <Input id="invite-code" readOnly value={issued.code} onFocus={e => e.target.select()} className="bg-card font-mono text-sm" />
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Copie agora e compartilhe em particular com a pessoa autorizada. A pessoa poderá definir a própria senha pelo link de ativação. O código não será exibido novamente ao sair desta tela.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" onClick={copy} variant="outline">{copied ? <Check className="size-4" /> : <Copy className="size-4" />}{copied ? 'Convite copiado' : 'Copiar convite'}</Button>
        <Button type="button" variant="ghost" onClick={() => { setIssued(null); setCopied(false) }}>Já salvei o convite</Button>
      </div>
    </div>}
    <div className="rounded-2xl border bg-card p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="font-semibold">Convites recentes</h2>
        <Button type="button" variant="ghost" size="sm" disabled={loading || busy} onClick={() => { setError(''); void load() }}><RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />Atualizar</Button>
      </div>
      {loading && !items.length ? <p role="status" className="py-6 text-sm text-muted-foreground">Carregando convites...</p>
        : !items.length ? <div className="rounded-xl border border-dashed p-8 text-center"><Mail className="mx-auto mb-3 size-7 text-muted-foreground" /><p className="text-sm font-medium">Nenhum convite por aqui.</p><p className="mt-1 text-sm text-muted-foreground">Gere o primeiro usando o e-mail da pessoa acima.</p></div>
        : <ul className="divide-y">{items.map(item => {
          const status = statusOf(item)
          return <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0"><p className="break-all text-sm font-medium">{item.email}</p><p className="mt-1 text-xs text-muted-foreground">{roles[item.role]} · Validade: {date(item.expiresAt)}</p></div>
            <div className="flex flex-wrap items-center gap-3"><span className="rounded-full bg-muted px-3 py-1 text-xs">{status}</span>
              {status === 'Pendente' && (revoking === item.id
                ? <div className="flex items-center gap-2"><Button size="sm" variant="destructive" disabled={busy} onClick={() => void revoke(item.id)}>Confirmar revogação</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setRevoking(null)} aria-label="Cancelar revogação"><X className="size-4" /></Button></div>
                : <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRevoking(item.id)}>Revogar</Button>)}
            </div>
          </li>
        })}</ul>}
    </div>
  </section>
}
