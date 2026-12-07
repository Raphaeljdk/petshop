'use client'
import { useEffect, useState } from 'react'
import { reports, type Report } from '@/lib/management-policy'
import type { managementSummary, crmDetail } from '@/lib/management-data'
import { portalRequest } from '@/components/cliente-portal/ExperienceProvider'
import { Button } from '@/components/ui/button'
type Data = {
  summary: Awaited<ReturnType<typeof managementSummary>>
  channels: string[]
  categories: string[]
  staff: { id: string; nome: string }[]
  sync: { status: string; lastSuccessAt: string | null; lastBlockedListings: number } | null
}
const names = [
  'Vendas',
  'Produtos',
  'Serviços',
  'Clientes',
  'Estoque',
  'Equipe',
  'Agendamentos',
  'Planos',
  'Fidelidade',
  'Campanhas',
  'Marketplaces',
  'Conversões',
  'Auditoria',
  'Carrossel',
]
const money = (n: number | null) =>
  n === null
    ? 'Sem base'
    : (n / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const rate = (n: number | null) => (n === null ? 'Sem medição' : (100 * n).toFixed(1) + '%')
export function ManagementConsole() {
  const [filters, setFilters] = useState({
      periodo: 'mes',
      canal: '',
      categoria: '',
      profissional: '',
      de: '',
      ate: '',
      minimo: '0',
    }),
    [type, setType] = useState('vendas'),
    [page, setPage] = useState(1),
    [data, setData] = useState<Data | null>(null),
    [report, setReport] = useState<(Report & { total: number }) | null>(null),
    [error, setError] = useState(''),
    [customer, setCustomer] = useState(''),
    [detail, setDetail] = useState<Awaited<ReturnType<typeof crmDetail>>>(null)
  const url = '/api/admin/gestao?' + new URLSearchParams(filters),
    list = url + '&relatorio=' + type,
    ready = filters.periodo !== 'intervalo' || !!(filters.de && filters.ate)
  function change(k: keyof typeof filters, v: string) {
    setPage(1)
    setFilters((p) => ({ ...p, [k]: v }))
  }
  useEffect(() => {
    const c = new AbortController()
    if (ready)
      portalRequest<Data>(url, { signal: c.signal })
        .then((v) => {
          setData(v)
          setError('')
        })
        .catch((e) => {
          if (!c.signal.aborted) setError(e.message)
        })
    return () => c.abort()
  }, [url, ready])
  useEffect(() => {
    setReport(null)
    const c = new AbortController()
    if (ready)
      portalRequest<Report & { total: number }>(list + '&pagina=' + page, { signal: c.signal })
        .then(setReport)
        .catch((e) => {
          if (!c.signal.aborted) setError(e.message)
        })
    return () => c.abort()
  }, [list, page, ready])
  useEffect(() => {
    setDetail(null)
    const c = new AbortController()
    if (customer)
      portalRequest<Awaited<ReturnType<typeof crmDetail>>>(
        '/api/admin/gestao?cliente=' + encodeURIComponent(customer),
        { signal: c.signal },
      )
        .then(setDetail)
        .catch((e) => {
          if (!c.signal.aborted) setError(e.message)
        })
    return () => c.abort()
  }, [customer])
  function select(k: keyof typeof filters, label: string, items: string[][]) {
    return (
      <label className="grid gap-1 text-sm">
        {label}
        <select
          className="rounded-md border bg-background p-2"
          value={filters[k]}
          onChange={(e) => change(k, e.target.value)}
        >
          {items.map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
    )
  }
  const s = data?.summary
  return (
    <section
      className="mt-6 min-w-0 space-y-4 rounded-2xl border bg-card p-4 sm:p-6"
      aria-labelledby="management-title"
    >
      <h2 id="management-title" className="text-2xl font-bold">
        Gestão da Matilha
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {select('periodo', 'Período', [
          ['dia', 'Hoje'],
          ['semana', 'Semana'],
          ['mes', 'Mês'],
          ['ano', 'Ano'],
          ['intervalo', 'Intervalo'],
        ])}
        {select('canal', 'Canal de venda', [
          ['', 'Todos'],
          ...(data?.channels || []).map((s) => [s, s]),
        ])}
        {select('categoria', 'Categoria', [
          ['', 'Todas'],
          ...(data?.categories || []).map((s) => [s, s]),
        ])}
        {select('profissional', 'Profissional da agenda', [
          ['', 'Todos'],
          ...(data?.staff || []).map((s) => [s.id, s.nome]),
        ])}
        <label className="grid gap-1 text-sm">
          Mínimo de estoque
          <input
            className="rounded border p-2"
            type="number"
            min="0"
            value={filters.minimo}
            onChange={(e) => change('minimo', e.target.value)}
          />
        </label>
        {filters.periodo === 'intervalo' && (
          <>
            {(['de', 'ate'] as const).map((k) => (
              <label key={k}>
                {k === 'de' ? 'De' : 'Até'}
                <input type="date" value={filters[k]} onChange={(e) => change(k, e.target.value)} />
              </label>
            ))}
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {s && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {[
            ['Vendas pagas', money(s.cents)],
            ['Pedidos pagos', s.orders],
            ['Ticket médio', money(s.ticket)],
            ['Clientes compradores', s.buyers],
            ['Recorrentes', s.repeat],
            ['Novos clientes', s.newCustomers],
            ['Agendamentos', s.appointments],
            ['Cancelamentos de agenda', s.cancelledBookings],
            ['Planos ativos hoje', s.plans],
            ['Cancelamentos de plano sincronizados', s.cancelledPlans],
            ['Conversão de compra', rate(s.purchaseRate)],
            ['Conversão de agenda', rate(s.bookingRate)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border p-3">
              <p className="text-xs text-muted-foreground">{k}</p>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Vendas por canal e categoria. Agenda por profissional. Conversões entre visitas com
        consentimento. A base atual consolida as unidades e carece de custos históricos para
        calcular margem.
      </p>
      {data?.sync && (
        <p>
          Sincronização dos canais · {data.sync.status} · {data.sync.lastBlockedListings}{' '}
          publicação(ões) bloqueada(s)
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <label>
          Relatório{' '}
          <select
            className="rounded border bg-background p-2"
            value={type}
            onChange={(e) => {
              setType(e.target.value)
              setPage(1)
              setCustomer('')
            }}
          >
            {reports.map((t, i) => (
              <option key={t} value={t}>
                {names[i]}
              </option>
            ))}
          </select>
        </label>
        {type === 'carrossel' && <p className="text-sm text-muted-foreground">Cada etapa conta uma vez por sessão, destaque e dia. A compra ou reserva é atribuída ao último clique no carrossel se a ação corresponder e ocorrer na mesma aba em até 30 minutos.</p>}
        {report && (
          <>
            <a className="p-2 underline" href={list + '&formato=xlsx'}>
              Baixar Excel
            </a>
            <a className="p-2 underline" href={list + '&formato=pdf'}>
              Baixar PDF
            </a>
          </>
        )}
      </div>
      {report && (
        <>
          <div
            className="max-h-96 overflow-auto"
            role="region"
            tabIndex={0}
            aria-label="Dados do relatório"
          >
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {report.columns.map((c) => (
                    <th key={c} className="p-2">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r, i) => (
                  <tr key={i} className="border-t">
                    {r.map((v, j) => (
                      <td key={j} className="p-2">
                        {type === 'clientes' && j === 0 ? (
                          <button className="underline" onClick={() => setCustomer(String(v))}>
                            Abrir histórico
                          </button>
                        ) : (
                          (v ?? '—')
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.total === 0 && <p>Nenhum registro para os filtros escolhidos.</p>}
          {report.total > 50 && (
            <div className="flex items-center gap-3">
              <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Anterior
              </Button>
              Página {page} de {Math.ceil(report.total / 50)}
              <Button disabled={page * 50 >= report.total} onClick={() => setPage(page + 1)}>
                Próxima
              </Button>
            </div>
          )}
        </>
      )}
      {detail && (
        <div>
          <h3 className="font-bold">{detail.nome}</h3>
          {detail.sections.map((s) => (
            <details key={s.title}>
              <summary>{s.title}</summary>
              <ul>
                {s.rows.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </details>
          ))}
          <Button variant="ghost" onClick={() => setCustomer('')}>
            Fechar histórico
          </Button>
        </div>
      )}
    </section>
  )
}
