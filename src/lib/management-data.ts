import { bannerIds, bannerLabels } from './carousel-policy'
import type { Prisma } from '@prisma/client'
import { db } from './db'
import { paidSaleWhere } from './sales-policy'
import { merchandiseBasis } from './club-policy'
import { isServiceProduct, officialStockFromSources } from './product-stock'
import { dateLabel, reports, type Filter, type Report } from './management-policy'
function saleFilter(f: Filter): Prisma.VendaWhereInput {
  return {
    ...paidSaleWhere,
    createdAt: f.range,
    ...(f.channel ? { canal: f.channel } : {}),
    ...(f.category ? { itens: { some: { produto: { categoria: f.category } } } } : {}),
  }
}
const agendaFilter = (f: Filter) => ({
  dataHora: f.range,
  ...(f.staff ? { profissionalId: f.staff } : {}),
})
async function sales(f: Filter) {
  const select = {
    id: true,
    clienteId: true,
    total: true,
    valorFrete: true,
    canal: true,
    createdAt: true,
  } as const
  const where = saleFilter(f)
  if (!f.category)
    return (await db.venda.findMany({ where, select, orderBy: { createdAt: 'desc' } })).map(
      (s) => ({ ...s, cents: Math.round(s.total * 100) }),
    )
  const list = await db.venda.findMany({
    where,
    select: {
      ...select,
      itens: {
        select: {
          precoUnit: true,
          quantidade: true,
          produtoId: true,
          produto: { select: { categoria: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  })
  return list.map((s) => ({
    ...s,
    cents: merchandiseBasis(s.total, s.valorFrete, s.itens, {
      category: f.category,
      productId: null,
    }),
  }))
}
export async function managementSummary(f: Filter) {
  const [orders, agenda, newCustomers, plans, cancelledPlans, visits, purchases, bookings] =
    await Promise.all([
      sales(f),
      db.agendamento.groupBy({ by: ['status'], where: agendaFilter(f), _count: { id: true } }),
      db.cliente.count({ where: { createdAt: f.range } }),
      db.portalCarePlanRequest.count({
        where: { status: 'ativo', OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      }),
      db.portalCarePlanRequest.count({
        where: { status: { in: ['cancelada', 'cancelado'] }, providerSyncedAt: f.range },
      }),
      ...([{}, { purchase: true }, { booking: true }] as const).map((extra) =>
        db.managementVisit.count({ where: { day: f.range, ...extra } }),
      ),
    ])
  const buyers = new Map<string, number>()
  let cents = 0
  for (const s of orders) {
    cents += s.cents
    if (s.clienteId) buyers.set(s.clienteId, (buyers.get(s.clienteId) || 0) + 1)
  }
  return {
    cents,
    orders: orders.length,
    ticket: orders.length ? Math.round(cents / orders.length) : null,
    buyers: buyers.size,
    repeat: [...buyers.values()].filter((n) => n > 1).length,
    newCustomers,
    plans,
    cancelledPlans,
    appointments: agenda.reduce((sum, a) => sum + a._count.id, 0),
    cancelledBookings: agenda
      .filter((a) => /cancel/.test(a.status))
      .reduce((s, a) => s + a._count.id, 0),
    visits,
    purchaseRate: visits ? purchases / visits : null,
    bookingRate: visits ? bookings / visits : null,
  }
}
export async function managementReport(type: (typeof reports)[number], f: Filter): Promise<Report> {
  switch (type) {
    case 'vendas':
      return {
        columns: ['Venda', 'Data', 'Canal', 'Valor (R$)'],
        rows: (await sales(f)).map((s) => [s.id, dateLabel(s.createdAt), s.canal, s.cents / 100]),
      }
    case 'produtos':
    case 'estoque': {
      const [stock, units] = await Promise.all([
        db.produto.findMany({
          where: { ativo: true, ...(f.category ? { categoria: f.category } : {}) },
          select: {
            id: true,
            nome: true,
            categoria: true,
            sku: true,
            estoque: true,
            estoqueIlimitado: true,
            mlItemId: true,
            amazonAsin: true,
            estoqueAmazon: true,
            estoqueMercadoLivre: true,
          },
        }),
        db.itemVenda.groupBy({
          by: ['produtoId'],
          where: { venda: saleFilter(f) },
          _sum: { quantidade: true },
        }),
      ])
      const counts = new Map(units.map((u) => [u.produtoId, u._sum.quantidade || 0])),
        days = (+f.range.lt - +f.range.gte) / 86400000,
        skuCounts = new Map<string, number>()
      for (const s of stock)
        if (s.sku) {
          const k = s.sku.trim().toUpperCase()
          skuCounts.set(k, (skuCounts.get(k) || 0) + 1)
        }
      const rows = stock
        .filter((s) => !isServiceProduct(s))
        .map((s) => ({ s, n: counts.get(s.id) || 0, q: officialStockFromSources(s) }))
        .sort((a, b) => b.n - a.n || a.s.nome.localeCompare(b.s.nome))
      if (type === 'produtos')
        return {
          columns: ['Produto', 'SKU', 'Categoria', 'Unidades vendidas', 'Estoque atual'],
          rows: rows.map(({ s, n, q }) => [s.nome, s.sku, s.categoria, n, q]),
        }
      return {
        columns: [
          'Produto',
          'SKU',
          'Estoque central',
          'Unidades vendidas',
          'Reposição estimada (7 dias)',
          'Alerta',
          'Conciliação',
        ],
        rows: rows.map(({ s, n, q }) => [
          s.nome,
          s.sku,
          q,
          n,
          Math.max(0, Math.ceil((7 * n) / days) - q),
          q <= f.min ? 'No mínimo ou abaixo' : !n ? 'Sem giro' : 'Em giro',
          s.sku && (skuCounts.get(s.sku.trim().toUpperCase()) || 0) > 1
            ? 'SKU repetido'
            : (s.mlItemId && s.estoqueMercadoLivre !== q) || (s.amazonAsin && s.estoqueAmazon !== q)
              ? 'Conferir canais'
              : null,
        ]),
      }
    }
    case 'servicos': {
      const rows = await db.processo.groupBy({
        by: ['servico'],
        where: {
          status: 'finalizado',
          fimAtendimento: f.range,
          ...(f.staff ? { agendamento: { profissionalId: f.staff } } : {}),
        },
        _count: { id: true },
        _sum: { valorServico: true },
        orderBy: { _count: { id: 'desc' } },
      })
      return {
        columns: ['Serviço', 'Concluídos', 'Valor de serviço (R$)'],
        rows: rows.map((r) => [r.servico, r._count.id, r._sum.valorServico]),
      }
    }
    case 'equipe': {
      const rows = await db.agendamento.groupBy({
          by: ['profissionalId', 'status'],
          where: agendaFilter(f),
          _count: { id: true },
        }),
        staff = await db.profissionalAgenda.findMany({ select: { id: true, nome: true } }),
        names = new Map(staff.map((s) => [s.id, s.nome]))
      return {
        columns: ['Profissional', 'Situação', 'Agendamentos'],
        rows: rows.map((r) => [
          names.get(r.profissionalId || '') || 'Sem atribuição',
          r.status,
          r._count.id,
        ]),
      }
    }
    case 'agendamentos': {
      const rows = await db.agendamento.findMany({
        where: agendaFilter(f),
        select: {
          dataHora: true,
          servico: true,
          status: true,
          profissional: { select: { nome: true } },
        },
        orderBy: { dataHora: 'desc' },
      })
      return {
        columns: ['Dia', 'Serviço', 'Situação', 'Profissional'],
        rows: rows.map((r) => [
          dateLabel(r.dataHora),
          r.servico,
          r.status,
          r.profissional?.nome || null,
        ]),
      }
    }
    case 'clientes': {
      const [people, orders, baths] = await Promise.all([
        db.cliente.findMany({
          where: { ativo: true, createdAt: { lt: f.range.lt } },
          select: { id: true, nome: true, createdAt: true },
        }),
        db.venda.groupBy({
          by: ['clienteId'],
          where: { ...saleFilter(f), createdAt: { lt: f.range.lt } },
          _max: { createdAt: true },
          _count: { id: true },
        }),
        db.processo.findMany({
          where: { status: 'finalizado', fimAtendimento: { lt: f.range.lt } },
          select: { fimAtendimento: true, pet: { select: { clienteId: true } } },
          orderBy: { fimAtendimento: 'desc' },
        }),
      ])
      const byCustomer = new Map(orders.map((o) => [o.clienteId, o])),
        care = new Map<string, { last: Date | null; n: number }>()
      for (const b of baths) {
        const prev = care.get(b.pet.clienteId)
        care.set(b.pet.clienteId, { last: prev?.last || b.fimAtendimento, n: (prev?.n || 0) + 1 })
      }
      return {
        columns: [
          'Ficha',
          'Cliente',
          'Cadastro',
          'Última compra',
          'Compras',
          'Último serviço',
          'Atendimentos',
          'Segmento',
        ],
        rows: people.map((p) => {
          const o = byCustomer.get(p.id),
            b = care.get(p.id),
            last = o?._max.createdAt
          return [
            p.id,
            p.nome,
            dateLabel(p.createdAt),
            dateLabel(last || null),
            o?._count.id || 0,
            dateLabel(b?.last || null),
            b?.n || 0,
            !last
              ? 'Sem compra'
              : last < f.range.gte
                ? 'Inativo no período'
                : o!._count.id > 1
                  ? 'Recorrente'
                  : 'Primeira compra',
          ]
        }),
      }
    }
    case 'planos': {
      const rows = await db.portalCarePlanRequest.findMany({
        where: { createdAt: f.range },
        select: {
          plan: { select: { title: true, sessions: true } },
          sessionsUsed: true,
          status: true,
          startsAt: true,
          expiresAt: true,
        },
      })
      return {
        columns: ['Plano', 'Situação', 'Início', 'Validade', 'Usos', 'Sessões'],
        rows: rows.map((r) => [
          r.plan.title,
          r.status,
          dateLabel(r.startsAt),
          dateLabel(r.expiresAt),
          r.sessionsUsed,
          r.plan.sessions,
        ]),
      }
    }
    case 'fidelidade': {
      const rows = await db.clubEntry.findMany({
        where: { happenedAt: f.range },
        select: {
          rule: { select: { title: true, asset: true } },
          amount: true,
          happenedAt: true,
          reversal: { select: { createdAt: true } },
        },
      })
      return {
        columns: ['Regra', 'Unidade', 'Valor', 'Data', 'Estorno'],
        rows: rows.map((r) => [
          r.rule.title,
          r.rule.asset,
          r.amount,
          dateLabel(r.happenedAt),
          dateLabel(r.reversal?.createdAt || null),
        ]),
      }
    }
    case 'campanhas': {
      const rows = await db.portalMessageDelivery.groupBy({
          by: ['kind', 'channel', 'status'],
          where: { kind: { startsWith: 'marketing:' }, createdAt: f.range },
          _count: { id: true },
        }),
        rules = await db.managementCampaign.findMany({ select: { id: true, title: true } }),
        names = new Map(rules.map((c) => [c.id, c.title]))
      return {
        columns: ['Campanha', 'Canal', 'Situação', 'Quantidade'],
        rows: rows.map((r) => [
          names.get(r.kind.slice(10)) || r.kind,
          r.channel,
          r.status,
          r._count.id,
        ]),
      }
    }
    case 'marketplaces': {
      const rows = await db.marketplaceStockIssue.findMany({
        where: { updatedAt: f.range },
        select: { channel: true, title: true, category: true, retryAfter: true, resolvedAt: true },
      })
      return {
        columns: ['Canal', 'Publicação', 'Ocorrência', 'Nova tentativa', 'Resolução'],
        rows: rows.map((r) => [
          r.channel,
          r.title,
          r.category,
          dateLabel(r.retryAfter),
          dateLabel(r.resolvedAt),
        ]),
      }
    }
    case 'carrossel': {
      if (process.env.MATILHA_METRICAS_AUTORIZADAS !== 'true' || process.env.NEXT_PUBLIC_MATILHA_METRICAS !== 'true') {
        return {columns:['Medição do carrossel'], rows:[['Coleta desativada neste ambiente.']]}
      }
      const counts = await db.carouselSignal.groupBy({
        by: ['banner','step'], where: {day:f.range}, _count: {_all:true},
      })
      return {
        columns: ['Destaque', 'Sessões/dia com visualização', 'Cliques em produtos', 'Cliques em agendar', 'Cliques em serviços', 'Compras atribuídas', 'Reservas atribuídas'],
        rows: bannerIds.map(banner => {
          const count = (step:string) => counts.find(row => row.banner === banner && row.step === step)?._count._all ?? 0
          return [bannerLabels[banner], ...['vista','loja','agenda','servicos','compra','reserva'].map(count)]
        }),
      }
    }
    case 'conversoes': {
      const rows = await db.managementVisit.groupBy({
        by: ['day', 'campaign', 'booking', 'purchase'],
        where: { day: f.range },
        _count: { id: true },
      })
      return {
        columns: ['Dia', 'Campanha', 'Compra', 'Agendamento', 'Visitas consentidas'],
        rows: rows.map((r) => [
          dateLabel(r.day),
          r.campaign,
          r.purchase ? 'Sim' : 'Não',
          r.booking ? 'Sim' : 'Não',
          r._count.id,
        ]),
      }
    }
    case 'auditoria': {
      const rows = await db.managementAudit.findMany({
        where: { createdAt: f.range },
        orderBy: { createdAt: 'desc' },
      })
      return {
        columns: ['Data UTC', 'Operador', 'Ação', 'Registro', 'Antes', 'Depois'],
        rows: rows.map((r) => [
          r.createdAt.toISOString(),
          r.actor,
          r.action,
          r.record,
          JSON.stringify(r.before),
          JSON.stringify(r.after),
        ]),
      }
    }
  }
}
export async function crmDetail(id: string) {
  const [customer, orders, care, prefs, contacts, plans] = await Promise.all([
    db.cliente.findUnique({ where: { id }, select: { nome: true } }),
    db.venda.findMany({
      where: { ...paidSaleWhere, clienteId: id },
      select: { createdAt: true, canal: true, total: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    db.processo.findMany({
      where: { pet: { clienteId: id } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { servico: true, status: true, createdAt: true },
    }),
    db.customerPreference.findMany({
      where: { clienteId: id, favorite: true },
      select: { produto: { select: { nome: true } } },
      take: 100,
    }),
    db.portalMessageDelivery.findMany({
      where: { clienteId: id },
      orderBy: { createdAt: 'desc' },
      select: { sentAt: true, kind: true, status: true, channel: true },
      take: 100,
    }),
    db.portalCarePlanRequest.findMany({
      where: { clienteId: id },
      select: { plan: { select: { title: true } }, status: true },
    }),
  ])
  if (!customer) return null
  return {
    nome: customer.nome,
    sections: [
      {
        title: 'Compras',
        rows: orders.map(
          (o) =>
            dateLabel(o.createdAt) +
            ' · ' +
            o.canal +
            ' · ' +
            o.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
        ),
      },
      {
        title: 'Atendimentos',
        rows: care.map((s) => dateLabel(s.createdAt) + ' · ' + s.servico + ' · ' + s.status),
      },
      { title: 'Preferências', rows: prefs.map((p) => p.produto.nome) },
      {
        title: 'Contatos e campanhas',
        rows: contacts.map((c) =>
          [dateLabel(c.sentAt), c.channel, c.kind, c.status].filter(Boolean).join(' · '),
        ),
      },
      { title: 'Planos', rows: plans.map((p) => p.plan.title + ' · ' + p.status) },
    ],
  }
}
