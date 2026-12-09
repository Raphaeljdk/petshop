import type { Prisma } from '@prisma/client'

export type CobrancaReserva = {
 status: string
 mercadoPagoStatus?: string | null
 mercadoPagoId?: string | null
 pagamentoOnlineIniciadoEm?: Date | null
 posPagamentoId?: string | null
 posPagoCentavos?: number | null
 creditoPresenteCentavos?: number
}

/** Cobrança criada não equivale a pagamento. Operações externas em curso exigem confirmação. */
export function bloqueioCancelamentoReserva(v: CobrancaReserva | null | undefined) {
 if (!v) return null
 if (v.status === 'concluida' || v.mercadoPagoStatus === 'approved' || v.posPagamentoId || (v.posPagoCentavos ?? 0) > 0 || (v.creditoPresenteCentavos ?? 0) > 0) return 'RESERVA_PAGA'
 if (v.status === 'cancelada' && ['rejected','cancelled','canceled','expired','refunded'].includes(v.mercadoPagoStatus ?? '')) return null
 if (v.mercadoPagoId || v.pagamentoOnlineIniciadoEm || v.mercadoPagoStatus) return 'PAGAMENTO_EM_CONCILIACAO'
 return ['pendente','cancelada'].includes(v.status) ? null : 'PAGAMENTO_EM_CONCILIACAO'
}

export async function cancelarReservaOnline(tx: Prisma.TransactionClient, agendamentoId: string, reply: string) {
 const ref = await tx.bookingRequest.findUnique({where:{agendamentoId},select:{id:true}})
 if (!ref) {
  if(await tx.processo.findUnique({where:{agendamentoId},select:{id:true}})) throw Error('ATENDIMENTO_VINCULADO')
  return
 }
 await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'booking-payment:'+ref.id}))`
 const b = await tx.bookingRequest.findUnique({where:{id:ref.id},include:{pagamentoVenda:true}})
 if (!b) throw Error('RESERVA_ONLINE')
 if (b.pagamentoVendaId) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'sale:'+b.pagamentoVendaId}))`
 const v = b.pagamentoVendaId ? await tx.venda.findUnique({where:{id:b.pagamentoVendaId},include:{_count:{select:{itens:true}}}}) : null
 const bloqueio = bloqueioCancelamentoReserva(v)
 if (bloqueio) throw Error(bloqueio)
 const processos=await tx.processo.findMany({where:{OR:[{agendamentoId},{bookingRequestId:b.id}]},include:{ficha:true,comandaVendas:{select:{id:true}},_count:{select:{comandaExtras:true}}}})
 for(const p of processos){
  if(p.status==='cancelado')continue
  if(p.status!=='novo'||p.inicioAtendimento||p.fimAtendimento||p.comandaFechadaEm||p.comandaPrincipalVendaId||p._count.comandaExtras||p.comandaVendas.some(x=>x.id!==v?.id)||(p.ficha&&p.ficha.checkinStatus!=='rascunho'))throw Error('ATENDIMENTO_VINCULADO')
 }
 if(v && v.status==='pendente'){
  if(v._count.itens)throw Error('ATENDIMENTO_VINCULADO')
  const changed=await tx.venda.updateMany({where:{id:v.id,status:'pendente',mercadoPagoId:null,mercadoPagoStatus:null,pagamentoOnlineIniciadoEm:null,posPagamentoId:null,creditoPresenteCentavos:0},data:{status:'cancelada'}})
  if(changed.count!==1)throw Error('PAGAMENTO_EM_CONCILIACAO')
 }
 for(const p of processos)if(p.status!=='cancelado')await tx.processo.update({where:{id:p.id},data:{status:'cancelado'}})
 await tx.bookingRequest.update({where:{id:b.id},data:{status:'cancelado',reply}})
}
