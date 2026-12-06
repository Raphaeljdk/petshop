'use client'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { portalRequest } from '@/components/cliente-portal/ExperienceProvider'
import { assets, milestones, sources } from '@/lib/club-policy'
type Item = {
  id: string
  title: string
  startsAt?: string
  endsAt?: string
  publishedAt?: string
  retiredAt?: string
}
type Config = { approved: boolean; rules: Item[]; milestones: Item[] }
const labels: Record<string, string> = {
  compra: 'Compra',
  banho: 'Banho e tosa',
  plano: 'Plano pago',
  indicacao: 'Indicação convertida',
  aniversario: 'Aniversário do pet',
  campanha: 'Campanha',
  administrador: 'Ação autorizada',
  pontos: 'Pontos',
  credito: 'Crédito promocional',
  cashback: 'Cashback',
  nivel: 'Nível',
  conquista: 'Conquista',
  medalha: 'Medalha',
  missao: 'Missão',
  meta: 'Meta',
}
function field(name: string, label: string, type = 'text', required = false) {
  return (
    <label className="grid gap-1 text-sm" key={name}>
      {label}
      <input
        className="rounded-md border bg-background p-2"
        type={type}
        name={name}
        required={required}
        min={type === 'number' ? 0 : undefined}
      />
    </label>
  )
}
function select(name: string, label: string, values: readonly string[]) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      <select name={name} className="rounded-md border bg-background p-2">
        {values.map((s) => (
          <option key={s} value={s}>
            {labels[s] ?? s}
          </option>
        ))}
      </select>
    </label>
  )
}
export function ClubManagement() {
  const [data, setData] = useState<Config | null>(null),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false)
  const load = useCallback(
    () =>
      portalRequest<Config>('/api/admin/clube')
        .then(setData)
        .catch((e: Error) => setMessage(e.message)),
    [],
  )
  useEffect(() => {
    void load()
  }, [load])
  async function save(payload: unknown) {
    setBusy(true)
    try {
      await portalRequest('/api/admin/clube', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      setMessage('Alteração registrada.')
      await load()
      return true
    } catch (e) {
      setMessage((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>, action: string) {
    e.preventDefault()
    const form = e.currentTarget,
      f = new FormData(form),
      s = (key: string) => String(f.get(key) || '').trim(),
      n = (key: string) => Number(s(key)),
      maybe = (key: string) => (s(key) ? n(key) : null)
    const payload =
      action === 'rule'
        ? {
            action,
            rule: {
              title: s('title'),
              asset: s('asset'),
              source: s('source'),
              fixed: n('fixed'),
              rateBps: n('rateBps'),
              minimumCents: n('minimumCents'),
              maximumGrant: maybe('maximumGrant'),
              minUseCents: n('minUseCents'),
              maxUseCents: maybe('maxUseCents'),
              validDays: maybe('validDays'),
              category: s('category') || null,
              productId: s('productId') || null,
              service: s('service') || null,
            },
          }
        : action === 'milestone'
          ? {
              action,
              milestone: {
                title: s('title'),
                kind: s('kind'),
                points: n('points'),
                description: s('description'),
              },
            }
          : action === 'grant'
            ? {
                action,
                ruleId: s('ruleId'),
                reference: s('reference'),
                clienteId: s('clienteId'),
                reason: s('reason'),
              }
            : { action, entryId: s('entryId'), reason: s('reason') }
    if (await save(payload)) form.reset()
  }
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5 mt-5">
      <h2 className="text-xl font-semibold">Configurações do Clube Matilha</h2>
      {data && !data.approved && (
        <p className="text-sm">
          As regras ficam em rascunho até a aprovação comercial.
        </p>
      )}
      <p role="status">{message}</p>
      <details>
        <summary>Nova regra de acúmulo</summary>
        <form
          className="grid gap-3 py-3 sm:grid-cols-2"
          onSubmit={(e) => void submit(e, 'rule')}
        >
          {field('title', 'Nome da regra', 'text', true)}
          {select('source', 'Origem', sources)}
          {select('asset', 'Benefício', assets)}
          {field('fixed', 'Valor fixo em pontos ou centavos', 'number')}
          {field(
            'rateBps',
            'Percentual de cashback em centésimos de 1%',
            'number',
          )}
          {field('minimumCents', 'Compra mínima em centavos', 'number')}
          {field('maximumGrant', 'Teto por lançamento', 'number')}
          {field('validDays', 'Validade em dias', 'number')}
          {field('minUseCents', 'Uso mínimo em centavos', 'number')}
          {field('maxUseCents', 'Limite de utilização em centavos', 'number')}
          {field('category', 'Categoria do catálogo')}
          {field('productId', 'Identificador do produto')}
          {field('service', 'Nome do serviço')}
          <Button disabled={busy}>Salvar rascunho</Button>
        </form>
      </details>
      <details>
        <summary>Novo nível ou conquista</summary>
        <form
          className="grid gap-3 py-3 sm:grid-cols-2"
          onSubmit={(e) => void submit(e, 'milestone')}
        >
          {select('kind', 'Tipo', milestones)}
          {field('title', 'Nome', 'text', true)}
          {field('points', 'Pontos necessários', 'number', true)}
          {field('description', 'Benefícios e condições', 'text', true)}
          <Button disabled={busy}>Salvar rascunho</Button>
        </form>
      </details>
      {data &&
        (['rule', 'milestone'] as const).map((kind) =>
          (kind === 'rule' ? data.rules : data.milestones).map((v) => {
            const active = !!(v.startsAt || v.publishedAt),
              closed = !!(v.endsAt || v.retiredAt)
            return (
              <div
                key={v.id}
                className="flex items-center flex-wrap gap-2 border-t py-2"
              >
                <b>{v.title}</b> ·{' '}
                {closed ? 'Encerrado' : active ? 'Em vigor' : 'Rascunho'}{' '}
                <code className="text-xs">{v.id}</code>
                {!closed && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || (!active && !data.approved)}
                    onClick={() =>
                      void save({
                        action: 'status',
                        id: v.id,
                        kind,
                        enabled: !active,
                      })
                    }
                  >
                    {active ? 'Encerrar' : 'Publicar'}
                  </Button>
                )}
              </div>
            )
          }),
        )}
      <details>
        <summary>Registrar ação autorizada</summary>
        <form
          onSubmit={(e) => void submit(e, 'grant')}
          className="grid gap-3 py-3 sm:grid-cols-2"
        >
          {field('ruleId', 'Identificador da regra', 'text', true)}
          {field('clienteId', 'Identificador do cliente', 'text', true)}
          {field('reference', 'Referência única da ação', 'text', true)}
          {field('reason', 'Justificativa', 'text', true)}
          <Button disabled={busy || !data?.approved}>
            Registrar lançamento
          </Button>
        </form>
      </details>
      <details>
        <summary>Estornar lançamento</summary>
        <form
          onSubmit={(e) => void submit(e, 'reverse')}
          className="grid gap-3 py-3 sm:grid-cols-2"
        >
          {field('entryId', 'Identificador do lançamento', 'text', true)}
          {field('reason', 'Motivo do estorno', 'text', true)}
          <Button disabled={busy}>Registrar estorno</Button>
        </form>
      </details>
    </section>
  )
}
