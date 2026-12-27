import { limiteOperacional } from '@/lib/operacao-policy'
import { conflitoOperacional,lerOperacao } from '@/lib/operacao'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { catalogoPorRaca, slugServico, listarServicosParaConfiguracao } from '@/lib/catalogo-servicos-matilha'
import { grupoParaRaca } from '@/lib/servicos-grupos-porte'
import { diaSaoPaulo, profissionaisDisponiveis } from '@/lib/agenda-servicos-dia'

import {diaDaSemana,resolverEscala,dentroDoExpediente} from '@/lib/agenda-escala-semanal'
import { horariosDoDia } from '@/lib/agenda-horarios-portal'

async function carregarDia(dia:string,todosServicos:ReturnType<typeof listarServicosParaConfiguracao>, banco:Prisma.TransactionClient=db, ignorarId?:string) {
  const [escala,profissionais,semanal]=await Promise.all([
    banco.agendaServicoDia.findUnique({where:{dia}}),
    banco.profissionalAgenda.findMany({where:{ativo:true},select:{id:true}}),
    banco.agendaEscalaSemanal.findUnique({where:{diaSemana:diaDaSemana(dia)},select:{diaSemana:true,inicio:true,fim:true,servicos:true,turnos:true}}),
  ])
  const efetiva=resolverEscala(dia,escala,semanal)
  if(!efetiva)return null
  const escalaDia=efetiva.servicos
  const ids = [...new Set(escalaDia.flatMap(s => s.profissionais))]
  const inicioDia=new Date(dia+'T00:00:00-03:00')
  const fimMaximo=new Date(inicioDia.getTime()+86400000)
  const bloqueios = await banco.agendaBloqueio.findMany({
    where: { profissionalId: { in: ids }, inicio: { lt: fimMaximo }, fim: { gt: inicioDia } },
    select: { profissionalId: true, inicio: true, fim: true },
  })
  // Os horários em andamento e futuros ocupam toda a duração do serviço, não só o minuto inicial.
  // Registros legados sem duração conhecida são tratados conservadoramente (até 12h).
  const agendados = await banco.agendamento.findMany({
    where:{...(ignorarId?{id:{not:ignorarId}}:{}),status:{in:['agendado','confirmado']},dataHora:{gte:new Date(inicioDia.getTime()-1440*60_000),lt:fimMaximo}},
    select:{profissionalId:true,dataHora:true,duracaoMinutos:true,servico:true,pet:{select:{raca:true}}},
  })
  const {config:operacao}=await lerOperacao(banco)
  const ocupados=agendados.flatMap(a=>{
    if(!a.profissionalId)return []
    const config=todosServicos.find(s=>slugServico(s.nome)===slugServico(a.servico))
    const grupo=config?grupoParaRaca(config.gruposPorte,a.pet.raca):null
    const minutos=a.duracaoMinutos??grupo?.duracaoMinutos??config?.duracaoMinutos??720
    return [{profissionalId:a.profissionalId,inicio:a.dataHora,fim:new Date(a.dataHora.getTime()+(minutos+operacao.intervaloMinutos)*60_000)}]
  })
  const ativos = new Set(profissionais.map(p => p.id))
  return {escalaDia,efetiva,ativos,operacao,agendados,intervaloMinutos:operacao.intervaloMinutos,intervalos:[...bloqueios,...ocupados]}
}
type ContextoDia=NonNullable<Awaited<ReturnType<typeof carregarDia>>>
function profissionaisDoHorario(ctx:ContextoDia,dia:string,s:{chave:string;duracaoMinutos:number},inicio:Date) {
  if(limiteOperacional(ctx.operacao,inicio,new Date(inicio.getTime()+s.duracaoMinutos*60000),ctx.agendados))return []
  const item=ctx.escalaDia.find(e=>e.chave===s.chave)
  const fim=new Date(inicio.getTime()+(s.duracaoMinutos+ctx.intervaloMinutos)*60000)
  return item&&diaSaoPaulo(inicio)===dia&&diaSaoPaulo(new Date(fim.getTime()-1))===dia?profissionaisDisponiveis(item.profissionais,ctx.ativos,ctx.intervalos,inicio,fim).filter(id=>dentroDoExpediente(dia,inicio,fim,id,ctx.efetiva)):[]
}
function servicoDisponivel(ctx:ContextoDia,dia:string,s:{chave:string;duracaoMinutos:number},inicio:Date){return profissionaisDoHorario(ctx,dia,s,inicio).length>0
}

export async function consultarCatalogoPublico(raca: string | null, desiredAt?: Date) {
  const configs=await db.servicoEsteticoConfig.findMany()
  const {todos:todosServicos,opcoes:porRaca,pendentes}=catalogoPorRaca(configs,raca)
  const base={opcoes:porRaca,pendentes}
  if (!porRaca.length) return {...base,motivo:!raca?.trim()?'raca-nao-cadastrada':pendentes.length?'servicos-pendentes':'raca-nao-cadastrada',servicos:[] as typeof porRaca}
  if (!desiredAt) return {...base,motivo:'escolher-horario',servicos:[] as typeof porRaca}
  const dia=diaSaoPaulo(desiredAt)
  const ctx=await carregarDia(dia,todosServicos)
  if(!ctx)return {...base,motivo:'dia-sem-escala',servicos:[] as typeof porRaca}
  const servicos=porRaca.filter(s=>servicoDisponivel(ctx,dia,s,desiredAt))
  // A lista não constitui uma reserva; a equipe confirma a capacidade da agenda.
  return { ...base, motivo: servicos.length ? null : 'sem-servicos-disponiveis', servicos }
}

/** Consulta somente leitura: uma carga da escala e dos bloqueios por dia. Não reserva horário. */
import {expireUnpaidBookings} from '@/lib/booking-expiry'

export async function consultarHorariosPublicos(raca:string|null,dia:string,chave:string, ignorarId?:string, profissionalId?:string|null, nomeReservado?:string) {
  if((await lerOperacao()).config.suspenso)return {horarios:[],motivo:'agendamentos-suspensos'}
  await expireUnpaidBookings()
  const configs=await db.servicoEsteticoConfig.findMany()
  const {todos,opcoes}=catalogoPorRaca(configs,raca)
  const servico=opcoes.find(s=>nomeReservado?(s.nome===nomeReservado||s.chave===slugServico(nomeReservado)):s.chave===chave)
  if(!servico)return {horarios:[],motivo:'servico-indisponivel'}
  const horarios=horariosDoDia(dia)
  if(!horarios.length)return {horarios:[],motivo:'dia-fora-do-limite'}
  const ctx=await carregarDia(dia,todos,db,ignorarId)
  if(!ctx)return {horarios:[],motivo:'dia-sem-escala'}
  const equipe=ctx.escalaDia.find(s=>s.chave===servico.chave)?.profissionais.filter(id=>ctx.ativos.has(id))??[]
  if(!equipe.length)return {horarios:[],motivo:'sem-profissional-servico'}
  const disponiveis=horarios.filter(h=>profissionaisDoHorario(ctx,dia,servico,new Date(dia+'T'+h+':00-03:00')).some(id=>!profissionalId||id===profissionalId))
  return {horarios:disponiveis,motivo:disponiveis.length?null:'sem-horarios'}
}

/** Chamado dentro da mesma transação da reserva. Não confia no horário exibido pelo navegador. */
export async function selecionarReservaAutomatica(tx:Prisma.TransactionClient,raca:string|null,servicoNome:string,inicio:Date, ignorarId?:string, manterProfissional?:string|null){
 const configs=await tx.servicoEsteticoConfig.findMany()
 const {todos,opcoes}=catalogoPorRaca(configs,raca)
 const servico=opcoes.find(s=>s.nome===servicoNome||s.chave===slugServico(servicoNome))
 if(!servico)return null
 if(await conflitoOperacional(tx,inicio,new Date(inicio.getTime()+servico.duracaoMinutos*60000),ignorarId))return null
 const dia=diaSaoPaulo(inicio)
 const ctx=await carregarDia(dia,todos,tx,ignorarId)
 if(!ctx)return null
 const ids=profissionaisDoHorario(ctx,dia,servico,inicio).filter(id=>!manterProfissional||id===manterProfissional)
 if(!ids.length)return null
 const carga=(id:string)=>ctx.intervalos.filter(x=>x.profissionalId===id).length
 const profissionalId=ids.sort((a,b)=>carga(a)-carga(b)||a.localeCompare(b))[0]
 return {servico,profissionalId}
}

/** Protege reservas automáticas também das alterações manuais e bloqueios. */
export async function conflitoAgenda(tx:Prisma.TransactionClient,params:{inicio:Date;fim?:Date;profissionalId?:string|null;petId?:string;ignorarId?:string;servico?:string}){
 const {inicio,profissionalId,petId,ignorarId}=params
 const configs=await tx.servicoEsteticoConfig.findMany()
 const todos=listarServicosParaConfiguracao(configs)
 const minutos=(nome:string,raca:string|null)=>{const c=todos.find(s=>slugServico(s.nome)===slugServico(nome));return (c?grupoParaRaca(c.gruposPorte,raca)?.duracaoMinutos??c.duracaoMinutos:null)??720}
 const pet=petId?await tx.pet.findUnique({where:{id:petId},select:{raca:true}}):null
 const duracao=params.servico?minutos(params.servico,pet?.raca??null):720
 const {config:operacao}=await lerOperacao(tx)
 const fimBase=params.fim??new Date(inicio.getTime()+duracao*60000)
 const fim=new Date(fimBase.getTime()+operacao.intervaloMinutos*60000)
 if(await conflitoOperacional(tx,inicio,fimBase,ignorarId))return {conflito:true,duracao}
 const or=[...(profissionalId?[{profissionalId}]:[]),...(petId?[{petId}]:[])]
 if(or.length){
  const rows=await tx.agendamento.findMany({where:{...(ignorarId?{id:{not:ignorarId}}:{}),OR:or,status:{in:['agendado','confirmado']},dataHora:{gte:new Date(inicio.getTime()-1440*60000),lt:fim}},select:{dataHora:true,duracaoMinutos:true,servico:true,pet:{select:{raca:true}}}})
  if(rows.some(r=>r.dataHora.getTime()+((r.duracaoMinutos??minutos(r.servico,r.pet.raca))+operacao.intervaloMinutos)*60000>inicio.getTime()))return {conflito:true,duracao}
 }
 if(profissionalId&&await tx.agendaBloqueio.findFirst({where:{profissionalId,inicio:{lt:fim},fim:{gt:inicio}},select:{id:true}}))return {conflito:true,duracao}
 return {conflito:false,duracao}
}
