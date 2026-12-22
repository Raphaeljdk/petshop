import { dadosRemarcacao, podeRemarcarReserva } from '@/lib/remarcacao-paga'
import { db } from '@/lib/db'
import { AuthError } from '@/lib/auth-http'
import { horarioSolicitavel } from '@/lib/agenda-horarios-portal'
import { conflitoAgenda, selecionarReservaAutomatica } from '@/lib/catalogo-agenda-publica'

export function remarcarAgendamento(id:string, clienteId:string, autorId:string, anterior:Date, novo:Date) {
  return db.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('matilha-agenda-reservas'))`
    const item = await tx.agendamento.findFirst({
      where:{ id, clienteId, pet:{clienteId,ativo:true} },
      include:{ pet:{select:{raca:true}}, ...dadosRemarcacao }
    })
    if (!item) throw new AuthError('Agendamento não encontrado.',404)
    if (!horarioSolicitavel(novo) || anterior.getTime()===novo.getTime())
      throw new AuthError('Escolha outro horário disponível.',400)
    if (!podeRemarcarReserva(item))
      throw new AuthError('Este atendimento precisa ser conferido pela equipe.',409)
    if (item.dataHora.getTime()===novo.getTime()) return {dataHora:item.dataHora}
    if (item.dataHora.getTime()!==anterior.getTime()) throw new AuthError('O horário mudou. Consulte a agenda novamente.',409)
    const reserva=await selecionarReservaAutomatica(tx,item.pet.raca,item.servico,novo,id,item.profissionalId)
    if (!reserva) throw new AuthError('Este horário ficou indisponível. Escolha outro.',409)
    const {servico,profissionalId}=reserva
    const pedido=item.bookingRequest
    if ((item.duracaoMinutos!==null && item.duracaoMinutos!==servico.duracaoMinutos) ||
        (pedido && (pedido.status!=='confirmado' || pedido.clienteId!==clienteId || pedido.petKey!==item.petId ||
        pedido.service!==item.servico || (!pedido.pagamentoVenda && pedido.servicoPrecoCentavos!==servico.precoCentavos))))
      throw new AuthError('A equipe precisa conferir as condições desta reserva.',409)
    const fim=new Date(novo.getTime()+servico.duracaoMinutos*60000)
    if ((await conflitoAgenda(tx,{inicio:novo,fim,profissionalId,petId:item.petId,ignorarId:id})).conflito)
      throw new AuthError('O horário coincide com outro atendimento ou bloqueio.',409)
    if (pedido && await tx.bookingRequest.findFirst({
      where:{clienteId,petKey:item.petId,desiredAt:novo,id:{not:pedido.id}},select:{id:true}
    })) throw new AuthError('Já existe uma reserva neste horário para o pet. Escolha outro horário.',409)
    await tx.agendamento.update({where:{id},data:{dataHora:novo,profissionalId,duracaoMinutos:servico.duracaoMinutos}})
    if (pedido) await tx.bookingRequest.update({where:{id:pedido.id},data:{desiredAt:novo,confirmedAt:novo}})
    await tx.agendaEvento.create({data:{agendamentoId:id,autorId,acao:'remarcado_cliente',detalhe:anterior.toISOString()+' → '+novo.toISOString()}})
    return {dataHora:novo}
  },{isolationLevel:'Serializable'})
}
