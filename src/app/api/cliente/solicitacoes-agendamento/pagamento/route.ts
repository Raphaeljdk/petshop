import { exigirAgendaOnline } from '@/lib/operacao'
import {NextRequest,NextResponse} from 'next/server'
import {z} from 'zod'
import {requiresFichaAtendimento} from '@/lib/atendimento-flow'
import {db} from '@/lib/db'
import {getUsuarioLogado} from '@/lib/auth-helpers'
import {experienceBody,experienceError} from '@/lib/customer-experience'
import {getOuCriarConfigPagamento} from '@/lib/mercado-pago'
import {checkoutTransparenteConfigurado} from '@/lib/mercado-pago-orders'

export const dynamic='force-dynamic'
export async function POST(req:NextRequest){
 try{
  const user=await getUsuarioLogado()
  if(!user?.cliente)return NextResponse.json({error:'Não autenticado.'},{status:401})
  await exigirAgendaOnline()
  const {id}=z.object({id:z.string().min(1).max(100)}).strict().parse(await experienceBody(req))
  const config=await getOuCriarConfigPagamento()
  const token=process.env.MERCADO_PAGO_ACCESS_TOKEN?.trim()||config.mercadoPagoAccessToken?.trim()
  if(!checkoutTransparenteConfigurado(config)||config.mercadoPagoSandbox||!token||token.startsWith('TEST-'))return NextResponse.json({error:'Pagamento real indisponível.'},{status:503})
  const clienteId=user.cliente.id
  const result=await db.$transaction(async tx=>{
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('matilha-agenda-reservas'))`
   await exigirAgendaOnline(tx)
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'booking-payment:'+id}))`
   const b=await tx.bookingRequest.findFirst({where:{id,clienteId,status:{in:['solicitado','confirmado']}},include:{pagamentoVenda:true,processo:{select:{id:true}}}})
   if(!b||(!b.pagamentoOnlineObrigatorio&&((!b.gravataFoto&&!b.gravataNome)||b.gravataPrecoCentavos!==500))||b.servicoPrecoCentavos==null||b.servicoPrecoCentavos<=0)return {error:'Agendamento sem preço confirmado ou sem pagamento online habilitado.',status:409}
   if(b.status==='solicitado'&&b.pagamentoOnlineObrigatorio&&Date.now()-b.createdAt.getTime()>=7200000)return {error:'Reserva expirada após duas horas. Escolha outro horário.',status:409}
   if(b.pagamentoVenda){
    if(b.pagamentoVenda.status==='cancelada')return {error:'Pagamento cancelado. Solicite conciliação à equipe antes de tentar novamente.',status:409}
    return {id:b.pagamentoVenda.id,total:b.pagamentoVenda.total,status:b.pagamentoVenda.status}
   }
   if(!b.processo&&((b.confirmedAt||b.desiredAt)<=new Date()))return {error:'Consulte a equipe para o pagamento de um atendimento já iniciado.',status:409}
   let processoId=b.processo?.id
   if(b.sinalCentavos!=null&&!processoId){
    const a=b.agendamentoId?await tx.agendamento.findUnique({where:{id:b.agendamentoId},include:{profissional:{select:{nome:true}}}}):null
    if(!a||a.clienteId!==clienteId||!['agendado','confirmado'].includes(a.status))return {error:'Reserva não disponível para abrir comanda.',status:409}
    const precisaFicha=requiresFichaAtendimento(a.servico)
    const p=await tx.processo.create({data:{agendamentoId:a.id,bookingRequestId:b.id,petId:a.petId,servico:a.servico,valorServico:b.servicoPrecoCentavos/100,responsavel:a.profissional?.nome,requiresFicha:precisaFicha,status:'novo',...(precisaFicha?{ficha:{create:{petId:a.petId,clienteId}}}:{})},select:{id:true}})
    processoId=p.id
   }
   const venda=await tx.venda.create({data:{clienteId,comandaProcessoId:processoId,canal:'site',status:'pendente',total:(b.sinalCentavos??(b.servicoPrecoCentavos+b.gravataPrecoCentavos))/100,subtotalProdutos:0,tipoEntrega:'retirada',valorFrete:0,observacoes:(b.sinalCentavos!=null?'Sinal de 50% — ':'')+'Agendamento'+(b.gravataPrecoCentavos?' e gravata personalizada':'')+' — serviços (NFS-e separada)'},select:{id:true,total:true,status:true}})
   await tx.bookingRequest.update({where:{id:b.id},data:{pagamentoVendaId:venda.id}})
   return venda
  },{isolationLevel:'Serializable'})
  if('error'in result && typeof result.status==='number')return NextResponse.json({error:result.error},{status:result.status})
  return NextResponse.json(result)
 }catch(e){return experienceError(e)}
}
