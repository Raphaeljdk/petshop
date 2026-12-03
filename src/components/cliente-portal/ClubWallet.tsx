'use client'
import { useCallback, useEffect, useState } from 'react'
import { portalRequest } from './ExperienceProvider'
import type { readWallet } from '@/lib/club-wallet'
import { Button } from '@/components/ui/button'
type Json<T> = T extends Date
  ? string
  : T extends object
    ? { [K in keyof T]: Json<T[K]> }
    : T
type Wallet = Json<Awaited<ReturnType<typeof readWallet>>>
const money = (n: number) =>
  (n / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const date = (s: string) =>
  new Date(s).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
const amount = (asset: string, n: number) =>
  asset === 'pontos' ? n + ' pontos' : money(n)
export function ClubWallet({
  version,
  onPoints,
}: {
  version: number
  onPoints: (v: number) => void
}) {
  const [wallet, setWallet] = useState<Wallet | null>(null),
    [issue, setIssue] = useState(''),
    [busy, setBusy] = useState(false)
  const update = useCallback(async () => {
    setBusy(true)
    try {
      const w = await portalRequest<Wallet>('/api/cliente/clube', {
        method: 'POST',
      })
      setWallet(w)
      onPoints(w.points)
      setIssue('')
    } catch {
      setIssue('Não foi possível consultar a carteira. Tente atualizar.')
    } finally {
      setBusy(false)
    }
  }, [onPoints])
  useEffect(() => {
    void update()
  }, [version, update])
  return (
    <section
      aria-labelledby="wallet-title"
      className="rounded-2xl border bg-card p-5 space-y-3"
    >
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h3 id="wallet-title" className="text-xl font-semibold">
          Minha carteira Matilha
        </h3>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void update()}
        >
          {busy ? 'Consultando…' : 'Atualizar carteira'}
        </Button>
      </div>
      {issue && <p role="alert">{issue}</p>}
      {wallet && (
        <>
          <p>
            <strong>{wallet.points} pontos</strong>
            {wallet.level && ' · ' + wallet.level.title}
          </p>
          {(wallet.cashbackCents > 0 || wallet.creditCents > 0) && (
            <p>
              Cashback {money(wallet.cashbackCents)} · Créditos promocionais{' '}
              {money(wallet.creditCents)}
            </p>
          )}
          {!wallet.history.length &&
            !wallet.coupons.length &&
            !wallet.gifts.length && (
              <p className="text-sm text-muted-foreground">
                Você ainda não tem benefícios lançados na carteira.
              </p>
            )}
          {wallet.milestones.length > 0 && (
            <details>
              <summary>Níveis e conquistas</summary>
              <ul>
                {wallet.milestones.map((m) => (
                  <li className="py-2" key={m.id}>
                    <b>{m.title}</b> ·{' '}
                    {m.achieved
                      ? 'Alcançado'
                      : m.points + ' pontos para alcançar'}
                    <p>{m.description}</p>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {wallet.coupons.length > 0 && (
            <details open>
              <summary>Meus cupons</summary>
              <ul>
                {wallet.coupons.map((c) => (
                  <li key={c.code} className="break-words py-1">
                    <strong>{c.code}</strong> ·{' '}
                    {c.available ? 'Disponível' : 'Encerrado'}
                    {c.expiresAt && ' · até ' + date(c.expiresAt)}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {wallet.history.length > 0 && (
            <details open>
              <summary>Extrato do clube</summary>
              <ol>
                {wallet.history.map((e) => (
                  <li className="border-t py-2 text-sm" key={e.id}>
                    <b>{e.title}</b> · {amount(e.asset, e.amount)} ·{' '}
                    {date(e.date)}
                    <p>
                      {(
                        {
                          estornado: 'Estornado',
                          vencido: 'Vencido',
                          utilizado: 'Utilizado',
                          disponivel: 'Disponível',
                        } as Record<string, string>
                      )[e.status] || e.status}
                      {e.expiresAt && ' · validade ' + date(e.expiresAt)}
                      {e.spent > 0 &&
                        ' · utilizado ' + amount(e.asset, e.spent)}
                    </p>
                    {e.reversal && (
                      <p>Estorno em {date(e.reversal.createdAt)}</p>
                    )}
                    {e.asset !== 'pontos' &&
                      (e.minUseCents > 0 || e.maxUseCents !== null) && (
                        <p>
                          Uso mínimo {money(e.minUseCents)}
                          {e.maxUseCents !== null &&
                            ' · limite ' + money(e.maxUseCents)}
                        </p>
                      )}
                  </li>
                ))}
              </ol>
            </details>
          )}
          {wallet.gifts.length > 0 && (
            <details>
              <summary>Vales-presente emitidos</summary>
              {wallet.gifts.map((g) => (
                <article key={g.id} className="py-2">
                  Vale de {money(g.amountCents)} · {g.status} · saldo{' '}
                  {money(g.balanceCents)}
                  {g.expiresAt && ' · até ' + date(g.expiresAt)}
                  {g.redemptions.map((r, i) => (
                    <p key={i}>
                      {date(r.createdAt)} · {money(r.amountCents)} · {r.status}
                    </p>
                  ))}
                </article>
              ))}
            </details>
          )}
          {wallet.referrals.length > 0 && (
            <details>
              <summary>Histórico de indicações</summary>
              {wallet.referrals.map((r) => (
                <p key={r.id}>
                  {date(r.createdAt)} ·{' '}
                  {r.status === 'beneficio_emitido'
                    ? 'Benefício emitido'
                    : 'Aguardando conversão'}
                </p>
              ))}
            </details>
          )}
        </>
      )}
    </section>
  )
}
