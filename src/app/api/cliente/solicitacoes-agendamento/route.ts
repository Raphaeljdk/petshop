import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-helpers'
import { experienceBody, experienceError } from '@/lib/customer-experience'
import { assertSameOrigin } from '@/lib/auth-http'
import { selecionarReservaAutomatica } from '@/lib/catalogo-agenda-publica'

import { expireUnpaidBookings } from '@/lib/booking-expiry'
import { bookingDeposit } from '@/lib/booking-payment'
import { cancelarReservaOnline } from '@/lib/booking-cancelamento'
import { inferirCategoriaAgenda } from '@/lib/agenda-servicos'
import { horarioNoIntervalo, podeAgendar } from '@/lib/agenda-horarios-portal'

export async function GET() {
  try {
    const user = await getUsuarioLogado()
    if (!user?.cliente)
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    await expireUnpaidBookings()
    return NextResponse.json(
      await db.bookingRequest.findMany({
        where: { clienteId: user.cliente.id },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include:{pagamentoVenda:{select:{id:true,total:true,status:true,mercadoPagoStatus:true}}},
      }),
    )
  } catch (error) {
    return experienceError(error)
  }
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req)
    const user = await getUsuarioLogado()
    if (!user?.cliente)
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    const input = z
      .object({
        modalidade: z.enum(['integral', 'sinal']).default('sinal'),
        petKey: z.string().min(1).max(100),
        service: z.string().trim().min(2).max(140),
        precoVisto: z.number().int().positive().optional(),
        minutosVistos: z.number().int().positive().optional(),
        profissionalId: z.string().min(1).max(100).optional(),
        desiredAt: z.string().datetime(),
        notes: z.string().trim().max(1000).optional(),
        gravataNome: z.string().trim().min(1).max(80).optional(),
        gravataIdeia: z.string().trim().max(400).optional(),
        gravataFoto: z.string().max(4000000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).optional(),
      })
      .strict().refine(v=>!v.gravataIdeia||!!(v.gravataFoto||v.gravataNome),'Informe o nome ou a foto da personalização.')
      .parse(await experienceBody(req, 4100000))
    const desired = new Date(input.desiredAt)
    if (
       !podeAgendar(desired,'CLIENTE') ||
      desired.getTime() > Date.now() + 180 * 86400000
    )
      return NextResponse.json(
        { error: 'Escolha um horário a partir de amanhã, nos próximos seis meses.' },
        { status: 400 },
      )
    if(!horarioNoIntervalo(desired))return NextResponse.json({error:'Escolha um horário em intervalos de 10 minutos.'},{status:400})
    const pet = await db.pet.findFirst({
      where: { id: input.petKey, clienteId: user.cliente.id, ativo: true },
    })
    if (!pet)
      return NextResponse.json({ error: 'Pet não encontrado' }, { status: 404 })
    if ((input.gravataFoto||input.gravataNome) && !input.service.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes('banho'))
      return NextResponse.json({ error: 'A gravata personalizada está disponível nos serviços de banho.' }, { status: 400 })
    await expireUnpaidBookings()
    const result=await db.$transaction(async tx=>{
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('matilha-agenda-reservas'))`
      const clienteId=user.cliente!.id
      const existente=await tx.bookingRequest.findUnique({where:{clienteId_petKey_desiredAt:{clienteId,petKey:pet.id,desiredAt:desired}},include:{pagamentoVenda:{select:{id:true,total:true,status:true,mercadoPagoStatus:true}}}})
      if(existente){
       if ((input.precoVisto != null && existente.servicoPrecoCentavos !== input.precoVisto) ||
           existente.gravataPrecoCentavos !== (input.gravataFoto || input.gravataNome ? 500 : 0))
         return {error:'Já existe uma reserva com outros valores neste horário. Confira seus agendamentos.',status:409}
       if ((existente.sinalCentavos != null) !== (input.modalidade === 'sinal')) {
         return {error:'Este horário já tem uma reserva com outra forma de pagamento. Consulte seus agendamentos.',status:409}
       }
       if(existente.agendamentoId&&['solicitado','confirmado'].includes(existente.status)&&existente.service===input.service&&(!input.profissionalId||await tx.agendamento.findFirst({where:{id:existente.agendamentoId,profissionalId:input.profissionalId},select:{id:true}})))return {booking:existente,reused:true}
       return {error:'Já existe um registro para este pet neste horário. Consulte seus agendamentos ou escolha outra hora.',status:409}
      }
      if(!podeAgendar(desired,'CLIENTE'))return {error:'Este horário já passou. Escolha outro.',status:409}
      const reserva=await selecionarReservaAutomatica(tx,pet.raca,input.service,desired,undefined,input.profissionalId)
      if(!reserva)return {error:'O horário não está mais disponível. Atualize a agenda e escolha outro.',status:409}
      const {servico,profissionalId}=reserva
      if (servico.nome !== input.service ||
          (input.precoVisto != null && input.precoVisto !== servico.precoCentavos) ||
          (input.minutosVistos != null && input.minutosVistos !== servico.duracaoMinutos))
        return {error:'O catálogo mudou. Atualize a página e confira os serviços antes de pagar.',status:409}
      const fim=new Date(desired.getTime()+servico.duracaoMinutos*60000)
      const conflitos=await tx.agendamento.findMany({where:{petId:pet.id,status:{in:['agendado','confirmado']},dataHora:{gte:new Date(desired.getTime()-1440*60000),lt:fim}},select:{dataHora:true,duracaoMinutos:true}})
      if(conflitos.some(a=>a.dataHora.getTime()+(a.duracaoMinutos??720)*60000>desired.getTime()))return {error:'Este pet já tem um atendimento que coincide com o horário escolhido.',status:409}
      const agendamento=await tx.agendamento.create({data:{clienteId,petId:pet.id,profissionalId,servico:servico.nome,categoria:inferirCategoriaAgenda(servico.nome),dataHora:desired,duracaoMinutos:servico.duracaoMinutos,status:'agendado',observacoes:input.notes||null}})
      const { profissionalId: _preferencia, modalidade, precoVisto: _preco, minutosVistos: _minutos, ...bookingInput } = input
      const booking=await tx.bookingRequest.create({data:{...bookingInput,clienteId,petName:pet.nome,desiredAt:desired,status:'solicitado',confirmationRef:agendamento.id,reply:'Horário reservado temporariamente. Aguardando pagamento.',agendamentoId:agendamento.id,sinalCentavos:bookingDeposit(servico.precoCentavos+(input.gravataFoto||input.gravataNome?500:0), modalidade),pagamentoOnlineObrigatorio:true,gravataPrecoCentavos:input.gravataFoto||input.gravataNome?500:0,servicoPrecoCentavos:servico.precoCentavos},include:{pagamentoVenda:{select:{id:true,total:true,status:true,mercadoPagoStatus:true}}}})
      await tx.agendaEvento.create({data:{agendamentoId:agendamento.id,acao:'reservado_aguardando_pagamento',autorId:user.id,detalhe:'Reserva pelo portal do cliente · '+servico.itens.map(s=>s.nome+' R$ '+(s.precoCentavos/100).toFixed(2).replace('.',',')+' ('+s.duracaoMinutos+' min)').join(' · ')}})
      return {booking,reused:false}
    },{isolationLevel:'Serializable'})
    if('error'in result)return NextResponse.json({error:result.error},{status:result.status})
    return NextResponse.json(result.booking,{status:result.reused?200:201})
  } catch (error) {
    if(['P2034','P2002'].includes((error as {code?:string})?.code||''))return NextResponse.json({error:'A agenda mudou durante a reserva. Atualize e tente novamente.'},{status:409})
    return experienceError(error)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    assertSameOrigin(req)
    const user = await getUsuarioLogado()
    if (!user?.cliente)
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    const id = z
      .string()
      .min(1)
      .max(100)
      .parse(req.nextUrl.searchParams.get('id'))
    const result = await db.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('matilha-agenda-reservas'))`
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'booking-payment:'+id}))`
      const b=await tx.bookingRequest.findFirst({where:{id,clienteId:user.cliente!.id},include:{processo:{select:{id:true}},agendamento:{include:{processo:{select:{id:true}}}}}})
      if(!b || !['solicitado','confirmado'].includes(b.status) || (b.confirmedAt||b.desiredAt)<=new Date())return null
      if((b.status==='confirmado' && (!b.agendamento || !['agendado','confirmado'].includes(b.agendamento.status))))return {ok:true,manual:true}
      if(!b.agendamentoId&&(b.pagamentoVendaId||b.processo))return {ok:true,manual:true}
      if(b.agendamentoId){
        await cancelarReservaOnline(tx,b.agendamentoId,'Cancelado pelo tutor.')
        await tx.agendamento.update({where:{id:b.agendamentoId},data:{status:'cancelado'}})
        await tx.agendaEvento.create({data:{agendamentoId:b.agendamentoId,acao:'cancelado',autorId:user.id,detalhe:'Cancelamento pelo tutor no portal'}})
      }
      await tx.bookingRequest.update({where:{id:b.id},data:{status:'cancelado',reply:'Cancelado pelo tutor.'}})
      return {ok:true,manual:false}
    },{isolationLevel:'Serializable'})
    if(!result)return NextResponse.json({error:'Agendamento não encontrado ou não pode ser cancelado.'},{status:409})
    return NextResponse.json(result)
  } catch (error) {
    if(error instanceof Error&&['RESERVA_PAGA','PAGAMENTO_EM_CONCILIACAO','ATENDIMENTO_VINCULADO'].includes(error.message))return NextResponse.json({ok:true,manual:true})
    return experienceError(error)
  }
}
