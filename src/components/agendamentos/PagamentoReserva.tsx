export type FinanceiroReserva = {
  status?: string
  servicoPrecoCentavos?: number | null
  gravataPrecoCentavos?: number | null
  sinalCentavos?: number | null
  pagamentoOnlineObrigatorio?: boolean
  pagamentoVenda?: { total: number; status: string; mercadoPagoStatus: string | null } | null
}

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const reais = (centavos: number) => moeda.format(centavos / 100)

export function resumoReserva(b?: FinanceiroReserva | null) {
  const venda = b?.pagamentoVenda
  const mp = venda?.mercadoPagoStatus
  const cobrado = venda ? Math.round(venda.total * 100) : null
  const previsto = b?.servicoPrecoCentavos == null ? null :
    b.servicoPrecoCentavos + (b.gravataPrecoCentavos ?? 0)
  const aprovado = venda?.status === 'concluida' && mp === 'approved'
  const sinal = b?.sinalCentavos != null
  const saldo = aprovado && sinal && previsto != null && cobrado === b?.sinalCentavos &&
    cobrado != null && previsto > cobrado ? previsto - cobrado : null
  let rotulo = 'Sem pagamento vinculado'
  if (mp === 'refunded') rotulo = 'Estornado'
  else if (mp === 'charged_back' || mp === 'in_mediation') rotulo = 'Em contestação'
  else if (aprovado) rotulo = sinal ? 'Sinal pago' : 'Pago'
  else if (mp === 'approved' || venda?.status === 'concluida') rotulo = 'Conferir pagamento'
  else if (mp === 'rejected') rotulo = b?.status === 'confirmado' ? 'Conferir pagamento' : 'Pagamento não confirmado'
  else if (mp === 'cancelled' || venda?.status === 'cancelada') rotulo = 'Cobrança cancelada'
  else if (mp === 'in_process' || mp === 'authorized') rotulo = 'Em processamento'
  else if (venda?.status === 'pendente' || mp === 'pending') rotulo = 'Aguardando pagamento'
  else if (venda) rotulo = 'Conferir pagamento'
  return { rotulo, aprovado, cobrado, previsto, saldo, sinal }
}

export function PagamentoReserva({ reserva, compacto = false }: {
  reserva?: FinanceiroReserva | null
  compacto?: boolean
}) {
  const { rotulo, aprovado, cobrado, previsto, saldo, sinal } = resumoReserva(reserva)
  if (compacto) return reserva ? <span> · {rotulo}{cobrado != null && ' ' + reais(cobrado)}</span> : null
  return <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-left text-xs tabular-nums">
    <span className={'rounded-md px-2 py-1 font-semibold ' + (aprovado && !sinal
      ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-950')}>{rotulo}</span>
    {rotulo === 'Conferir pagamento' && <span>Verifique a transação antes de cobrar novamente.</span>}
    {cobrado != null && <span>Cobrança {reais(cobrado)}</span>}
    {aprovado && !sinal && <span>Saldo da reserva {reais(0)}</span>}
    {(!aprovado || sinal) && previsto != null && <span>Valor previsto {reais(previsto)}</span>}
    {aprovado && sinal && <span>{saldo != null ? 'Saldo após sinal ' + reais(saldo) + ' · ' : ''}Conferir comanda</span>}
  </span>
}
