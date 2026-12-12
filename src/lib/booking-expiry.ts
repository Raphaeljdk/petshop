import {db} from '@/lib/db'
import {cancelarReservaOnline} from '@/lib/booking-cancelamento'

export const BOOKING_TTL_MS=2*60*60*1000
export async function expireUnpaidBookings(now=new Date()){
 const cutoff=new Date(now.getTime()-BOOKING_TTL_MS)
 const rows=await db.bookingRequest.findMany({where:{status:'solicitado',pagamentoOnlineObrigatorio:true,agendamentoId:{not:null},createdAt:{lte:cutoff}},select:{id:true,agendamentoId:true},take:100,orderBy:{createdAt:'asc'}})
 let cancelled=0
 for(const row of rows){
  try{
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
