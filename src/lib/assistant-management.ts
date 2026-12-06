import { db } from './db'
import { managementSummary, managementReport } from './management-data'
import { reportFilter } from './management-policy'
import { money, normalize } from './storefront-catalog'
export async function managementAnswer(message: string) {
  const q = normalize(message)
  const f = reportFilter(
    new URLSearchParams({
      periodo: q.includes('ano')
        ? 'ano'
        : q.includes('mes')
          ? 'mes'
          : q.includes('semana')
            ? 'semana'
            : 'dia',
    }),
  )
  if (/mais venderam|mais vendidos/.test(q)) {
    const data = await managementReport('produtos', f)
    const rows = data.rows.filter((r) => Number(r[3]) > 0).slice(0, 5)
    return rows.length
      ? rows.map((r) => r[0] + ' · ' + r[3] + ' unidades').join('\n')
      : 'Nenhum produto com venda registrada neste período.'
  }
  if (/reposicao|repor|previsao|demanda/.test(q)) {
    const period = reportFilter(
      new URLSearchParams({
        periodo: 'intervalo',
        de: new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10),
        ate: f.to,
      }),
    )
    const { rows } = await managementReport('estoque', period)
    const ranked = rows
      .filter((r) => Number(r[3]) >= 10 && Number(r[4]) > 0)
      .sort((a, b) => Number(b[4]) - Number(a[4]))
      .slice(0, 5)
    return ranked.length
      ? 'Reposição estimada para sete dias, considerando o estoque e a média de vendas das últimas quatro semanas. ' +
          ranked.map((r) => r[0] + ' · ' + r[4] + ' unidades').join('; ')
      : 'Os dados das últimas quatro semanas não indicam uma sugestão de reposição para produtos com pelo menos dez unidades vendidas.'
  }
  if (q.includes('inativ')) {
    const r = await managementReport('clientes', f)
    return (
      r.rows.filter((r) => r[7] === 'Inativo no período').length +
      ' clientes com compras anteriores e nenhuma compra no período selecionado.'
    )
  }
  if (q.includes('vencer')) {
    const count = await db.portalCarePlanRequest.count({
      where: {
        status: 'ativo',
        expiresAt: { gte: new Date(), lte: new Date(Date.now() + 30 * 86400000) },
      },
    })
    return count + ' planos ativos vencem nos próximos 30 dias.'
  }
  if (/funcionario|profissional/.test(q)) {
    const { rows } = await managementReport('equipe', f)
    const counts = new Map<string, number>()
    for (const [name, status, count] of rows)
      if (name && status === 'concluido')
        counts.set(String(name), (counts.get(String(name)) || 0) + Number(count))
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
    return best
      ? best[0] + ' concluiu ' + best[1] + ' atendimentos.'
      : 'Nenhum atendimento concluído com profissional identificado no período.'
  }
  if (q.includes('campanha')) {
    const { rows } = await managementReport('conversoes', f)
    return rows.length
      ? 'O relatório de conversões contém ' +
          rows.length +
          ' grupos de eventos consentidos neste período. Consulte a gestão para comparar as campanhas.'
      : 'Ainda não há conversões consentidas que permitam comparar campanhas neste período.'
  }
  const d = await managementSummary(f)
  return (
    'De ' +
    f.from +
    ' a ' +
    f.to +
    ': ' +
    d.orders +
    ' vendas, ' +
    money(d.cents / 100) +
    ', ' +
    d.appointments +
    ' agendamentos e ' +
    d.plans +
    ' planos ativos.'
  )
}
