'use client'
import { useState, useCallback, useEffect, type FormEvent } from 'react'
import { portalRequest } from '@/components/cliente-portal/ExperienceProvider'
import { Button } from '@/components/ui/button'
import { seasons, sections, triggers } from '@/lib/management-policy'
import { catalogGroups, type ShopProduct } from '@/lib/storefront-catalog'
type Row = {
  id: string
  title: string
  publishedAt?: string
  withdrawnAt?: string
  active?: boolean
  startsAt?: string
  endsAt?: string
}
type Data = { editions: Row[]; campaigns: Row[]; enabled: boolean }
const endpoint = '/api/admin/gestao/editorial',
  control = 'w-full rounded-lg border bg-background p-2'
const names: Record<string, string> = {
  pascoa: 'Páscoa',
  'ano-novo': 'Ano Novo',
  'dia-dos-animais': 'Dia dos Animais',
  'black-friday': 'Black Friday',
  estatico: 'Estático',
  aniversario: 'Aniversário',
  avaliacao: 'Avaliação de atendimento',
  recompra: 'Recompra',
  renovacao: 'Renovação do plano',
  lancamento: 'Lançamento',
}
const label = (s: string) => names[s] || s.charAt(0).toUpperCase() + s.slice(1)
function field(k: string, l: string, type = 'text', required = false) {
  return (
    <label key={k} className="grid gap-1 text-sm">
      {l}
      <input
        className={control}
        name={k}
        type={type}
        min={type === 'number' ? 1 : undefined}
        required={required}
      />
    </label>
  )
}
function select(k: string, l: string, list: readonly string[], optional = '') {
  return (
    <label className="grid gap-1 text-sm">
      {l}
      <select name={k} className={control}>
        {optional && <option value="">{optional}</option>}
        {list.map((s) => (
          <option key={s} value={s}>
            {label(s)}
          </option>
        ))}
      </select>
    </label>
  )
}
export function EditorialManager() {
  const [data, setData] = useState<Data | null>(null),
    [products, populate] = useState<ShopProduct[]>([]),
    [msg, setMsg] = useState(''),
    [busy, setBusy] = useState(false)
  const load = useCallback(
    () =>
      portalRequest<Data>(endpoint)
        .then(setData)
        .catch((e) => setMsg(e.message)),
    [],
  )
  useEffect(() => {
    void load()
    portalRequest<ShopProduct[]>('/api/public/produtos')
      .then(populate)
      .catch(() => {})
  }, [load])
  async function save(v: unknown) {
    setBusy(true)
    try {
      await portalRequest(endpoint, { method: 'POST', body: JSON.stringify(v) })
      setMsg('Alteração registrada.')
      await load()
      return true
    } catch (e) {
      setMsg((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  const groups = catalogGroups(products)
  function product(k: string, l: string, m = false) {
    return (
      <label key={k} className="grid gap-1 text-sm">
        {l}
        <select name={k} className={control} multiple={m}>
          {!m && <option value="">Sem seleção</option>}
          {products.map((p) => (
            <option value={p.id} key={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
    )
  }
  async function draft(e: FormEvent<HTMLFormElement>, action: string) {
    e.preventDefault()
    const form = e.currentTarget,
      f = new FormData(form),
      s = (k: string) => String(f.get(k) || '').trim()
    let settings
    if (action === 'edicao') {
      const categoryOrder = s('order')
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
      if (categoryOrder.some((k) => !groups.some((g) => g.id === k))) {
        setMsg('Escolha categorias do catálogo.')
        return
      }
      settings = {
        title: s('title'),
        badge: s('badge'),
        headline: s('headline'),
        accent: s('accent'),
        description: s('description'),
        theme: s('theme') || null,
        motion: s('motion'),
        shelf: s('shelf'),
        bannerProductId: s('bannerProductId'),
        featured: f.getAll('featured'),
        hidden: f.getAll('hidden'),
        categoryOrder,
        mascotProducts: Object.fromEntries(
          ['osso', 'frasco', 'tigela', 'corda', 'acessorios']
            .map((k) => [k, s(k)])
            .filter(([, v]) => v),
        ),
      }
    } else
      settings = {
        title: s('title'),
        trigger: s('trigger'),
        channel: s('channel'),
        message: s('message'),
        days: Number(s('days')),
        frequencyDays: Number(s('frequencyDays')),
        targetId: s('targetId'),
        startsAt: new Date(s('start')).toISOString(),
        endsAt: new Date(s('end')).toISOString(),
      }
    if (await save({ action, settings })) form.reset()
  }
  function item(r: Row, kind: string) {
    const active = kind === 'edicao' ? !!r.publishedAt : r.active
    return (
      <article key={r.id} className="space-y-2 rounded border p-3">
        <b>{r.title}</b> ·{' '}
        {r.withdrawnAt ? 'Encerrada' : active ? 'Publicada ou agendada' : 'Rascunho'}{' '}
        {kind === 'edicao' && (
          <a className="underline" href={'/gestao/preview/' + r.id}>
            Ver prévia
          </a>
        )}
        {!r.withdrawnAt &&
          (active ? (
            <Button
              size="sm"
              onClick={() => void save({ action: 'encerrar', id: r.id, kind })}
              disabled={busy}
            >
              Encerrar
            </Button>
          ) : (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const f = new FormData(e.currentTarget)
                void save({
                  action: 'publicar',
                  id: r.id,
                  kind,
                  start: f.get('start')
                    ? new Date(String(f.get('start'))).toISOString()
                    : r.startsAt || new Date().toISOString(),
                  end: f.get('end')
                    ? new Date(String(f.get('end'))).toISOString()
                    : r.endsAt || null,
                })
              }}
            >
              {kind === 'edicao' && (
                <>
                  {field('start', 'Início opcional', 'datetime-local')}
                  {field('end', 'Encerramento opcional', 'datetime-local')}
                </>
              )}
              <Button disabled={busy || (kind === 'campanha' && !data?.enabled)}>Publicar</Button>
            </form>
          ))}
      </article>
    )
  }
  return (
    <section className="mt-5 space-y-4 rounded-2xl border bg-card p-5">
      <h2 className="text-xl font-bold">Vitrine e campanhas</h2>
      <p role="status">{msg}</p>
      <details>
        <summary>Criar edição da vitrine</summary>
        <form className="grid gap-3 py-3 md:grid-cols-2" onSubmit={(e) => void draft(e, 'edicao')}>
          {field('title', 'Nome', 'text', true)}
          {field('badge', 'Chamada do banner')}
          {field('headline', 'Título principal')}
          {field('accent', 'Destaque do título')}
          {field('description', 'Descrição')}
          {select('theme', 'Tema', seasons, 'Identidade padrão')}
          {select('motion', 'Movimento', ['normal', 'suave', 'estatico'])}
          {select('shelf', 'Destino', ['novidades', 'ofertas', 'catalogo'])}
          {product('bannerProductId', 'Imagem do produto no banner')}
          {product('featured', 'Produtos em destaque', true)}
          {field('order', 'Ordem dos identificadores de categorias, separados por vírgula')}
          <p className="text-sm">{groups.map((g) => g.label + ' (' + g.id + ')').join(' · ')}</p>
          <fieldset>
            <legend>Ocultar seções</legend>
            {sections.map((s) => (
              <label className="inline-flex gap-1 p-1" key={s}>
                <input type="checkbox" name="hidden" value={s} />
                {label(s)}
              </label>
            ))}
          </fieldset>
          {['osso', 'frasco', 'tigela', 'corda', 'acessorios'].map((k) =>
            product(k, 'Produto junto ao Husky · ' + label(k)),
          )}
          <Button disabled={busy}>Salvar edição</Button>
        </form>
      </details>
      {data?.editions.map((r) => item(r, 'edicao'))}
      <details>
        <summary>Criar campanha automática</summary>
        <form
          className="grid gap-3 py-3 md:grid-cols-2"
          onSubmit={(e) => void draft(e, 'campanha')}
        >
          {field('title', 'Nome', 'text', true)}
          {select('trigger', 'Condição', triggers)}
          {select('channel', 'Canal', ['email', 'whatsapp'])}
          {field('message', 'Texto', 'text', true)}
          {field('targetId', 'ID de produto ou código de cupom, quando aplicável')}
          {field('days', 'Janela em dias', 'number', true)}
          {field('frequencyDays', 'Intervalo mínimo de contato em dias', 'number', true)}
          {field('start', 'Início', 'datetime-local', true)}
          {field('end', 'Encerramento', 'datetime-local', true)}
          <Button disabled={busy}>Salvar campanha</Button>
        </form>
      </details>
      {data?.campaigns.map((r) => item(r, 'campanha'))}
    </section>
  )
}
