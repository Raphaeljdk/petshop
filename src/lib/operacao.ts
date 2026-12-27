import { db } from '@/lib/db'
import type { Prisma } from '@prisma/client'
import { AuthError } from '@/lib/auth-http'
import { operacaoPadrao,operacaoSchema,mensagemSuspensao,limiteOperacional } from './operacao-policy'
export const operacaoRecord='matilha:operacao:config'
export async function lerOperacao(banco:Pick<Prisma.TransactionClient,'managementAudit'>=db){
 const row=await banco.managementAudit.findFirst({where:{record:operacaoRecord,action:'configurar_operacao'},orderBy:[{createdAt:'desc'},{id:'desc'}]})
 return {config:row?operacaoSchema.parse(row.after):operacaoPadrao,version:row?.id??null}
}
export async function exigirAgendaOnline(banco:Pick<Prisma.TransactionClient,'managementAudit'>=db){
 const {config}=await lerOperacao(banco)
 if(config.suspenso)throw new AuthError(mensagemSuspensao,409)
}
export async function conflitoOperacional(tx:Prisma.TransactionClient,inicio:Date,fim:Date,ignorarId?:string){
 const {config}=await lerOperacao(tx)
 const dia=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(inicio)
 const inicioDia=new Date(dia+'T00:00:00-03:00')
 const ocupados=await tx.agendamento.findMany({where:{...(ignorarId?{id:{not:ignorarId}}:{}),status:{in:['agendado','confirmado']},dataHora:{gte:new Date(inicioDia.getTime()-86400000),lt:new Date(inicioDia.getTime()+86400000)}},select:{dataHora:true,duracaoMinutos:true}})
 return limiteOperacional(config,inicio,fim,ocupados)
}
