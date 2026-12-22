// Usado tanto na listagem do tutor como na transação que troca o horário.
export const dadosRemarcacao = {
  processo: {select: {
    status:true, inicioAtendimento:true, fimAtendimento:true, comandaFechadaEm:true,
    ficha:{select:{checkinStatus:true,checkinSubmittedAt:true,checkoutFinalizadoAt:true}},
  }},
  bookingRequest: {select:{
    id:true, status:true, clienteId:true, petKey:true, service:true, sinalCentavos:true,
    servicoPrecoCentavos:true, gravataPrecoCentavos:true, pagamentoOnlineObrigatorio:true,
    pagamentoVenda:{select:{clienteId:true, status:true, mercadoPagoStatus:true, total:true}},
  }},
} as const

type Reserva = {
  clienteId:string
  petId:string
  servico:string
  status:string
  dataHora:Date
  processo: {
    status:string
    inicioAtendimento:Date|null
    fimAtendimento:Date|null
    comandaFechadaEm:Date|null
    ficha:{checkinStatus:string; checkinSubmittedAt:Date|null; checkoutFinalizadoAt:Date|null}|null
  }|null
  bookingRequest: {
    status:string
    clienteId:string
    petKey:string
    service:string
    sinalCentavos:number|null
    servicoPrecoCentavos:number|null
    gravataPrecoCentavos:number
    pagamentoOnlineObrigatorio:boolean
    pagamentoVenda:{clienteId:string|null; status:string; mercadoPagoStatus:string|null; total:number}|null
  }|null
}

export function podeRemarcarReserva(item:Reserva, agora=Date.now()) {
  if (item.dataHora.getTime() <= agora || !['agendado','confirmado'].includes(item.status)) return false
  const p=item.processo
  const b=item.bookingRequest
  if (p && (p.status !== 'novo' || p.inicioAtendimento || p.fimAtendimento || p.comandaFechadaEm ||
      (p.ficha && (p.ficha.checkinStatus !== 'rascunho' || p.ficha.checkinSubmittedAt || p.ficha.checkoutFinalizadoAt)))) return false
  if (!b) return !p
  if (b.clienteId !== item.clienteId || b.petKey !== item.petId || b.service !== item.servico || b.status !== 'confirmado') return false
  const v=b.pagamentoVenda
  if (!v) return !p && !b.pagamentoOnlineObrigatorio
  const valor=b.sinalCentavos ?? ((b.servicoPrecoCentavos ?? 0) + b.gravataPrecoCentavos)
  return valor > 0 && v.clienteId === item.clienteId && v.status === 'concluida' &&
    v.mercadoPagoStatus === 'approved' && Math.round(v.total*100) === valor
}
