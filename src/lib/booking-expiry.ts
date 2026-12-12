import {db} from '@/lib/db'
import {getOuCriarConfigPagamento} from '@/lib/mercado-pago'
import {consultarOrderMercadoPago,cancelarOrderMercadoPago,mapearOrderParaVenda} from '@/lib/mercado-pago-orders'
import {orderConfereComanda} from '@/lib/comanda-pagamento-policy'
import {applyPaymentSaleState} from '@/lib/payment-sale-state'
import {cancelarReservaOnline} from '@/lib/booking-cancelamento'

export const BOOKING_TTL_MS=2*60*60*1000
export async function expireUnpaidBookings(now=new Date()){
 const cutoff=new Date(now.getTime()-BOOKING_TTL_MS)
 const rows=await db.bookingRequest.findMany({where:{status:'solicitado',pagamentoOnlineObrigatorio:true,agendamentoId:{not:null},createdAt:{lte:cutoff}},select:{id:true,agendamentoId:true},take:100,orderBy:{createdAt:'asc'}})
 let cancelled=0
 for(const row of rows){
  try{
   const snapshot=await db.bookingRequest.findUnique({where:{id:row.id},include:{pagamentoVenda:true}})
   const sale=snapshot?.pagamentoVenda
   if(sale?.status==='pendente'&&sale.mercadoPagoId&&!/^SIM[-_]/i.test(sale.mercadoPagoId)){
    const config=await getOuCriarConfigPagamento()
    let order=await consultarOrderMercadoPago(sale.mercadoPagoId,config)
    if(!orderConfereComanda(order.raw,sale))continue
    let state=mapearOrderParaVenda(order.status,order.statusDetail)
    if(!state.aprovado&&!state.rejeitado){
     try{await cancelarOrderMercadoPago(sale.mercadoPagoId,config)}catch{}
     order=await consultarOrderMercadoPago(sale.mercadoPagoId,config)
     if(!orderConfereComanda(order.raw,sale))continue
     state=mapearOrderParaVenda(order.status,order.statusDetail)
    }
    if(state.aprovado){await applyPaymentSaleState(sale.id,{status:'concluida',mercadoPagoStatus:'approved'});continue}
    if(!state.rejeitado)continue
    await applyPaymentSaleState(sale.id,{status:'cancelada',mercadoPagoStatus:'cancelled'})
   }
   const changed=await db.$transaction(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('matilha-agenda-reservas'))`
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'booking-payment:'+row.id}))`
    const b=await tx.bookingRequest.findUnique({where:{id:row.id}})
    if(!b?.agendamentoId||b.status!=='solicitado'||!b.pagamentoOnlineObrigatorio||b.createdAt>cutoff)return false
    const agenda=await tx.agendamento.findUnique({where:{id:b.agendamentoId}})
    if(agenda?.status!=='agendado')return false
    await cancelarReservaOnline(tx,b.agendamentoId,'Reserva expirada após 2 horas sem pagamento.')
    await tx.agendamento.update({where:{id:b.agendamentoId},data:{status:'cancelado'}})
    return true
   },{isolationLevel:'Serializable'})
   if(changed)cancelled++
  }catch(error){
   // Cobranças em conciliação ou atendimentos iniciados nunca são liberados sem confirmação.
   console.error('[booking-expiry]',row.id,error)
  }
 }
 return {checked:rows.length,cancelled}
}
