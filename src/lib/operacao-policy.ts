import { z } from 'zod'
export const avisoPadrao = 'Nosso site ainda está em fase de finalização.\n\nTemporariamente, não estamos realizando atendimentos ou agendamentos pelo site.\n\nAgradecemos a compreensão!'
export const operacaoSchema = z.object({
 avisoAtivo:z.boolean().default(true), titulo:z.string().trim().min(3).max(100).default('AVISO IMPORTANTE'),
 mensagem:z.string().trim().min(10).max(1000).default(avisoPadrao),
 suspenso:z.boolean().default(true), retorno:z.string().datetime().nullable().default(null),
 motivo:z.string().trim().max(300).default('Finalização do site'),
 limiteDiario:z.number().int().min(1).max(1000).nullable().default(null),
 limiteSimultaneo:z.number().int().min(1).max(100).nullable().default(null),
 intervaloMinutos:z.number().int().min(0).max(180).default(0),
 bloqueios:z.array(z.object({inicio:z.string().datetime(),fim:z.string().datetime(),motivo:z.string().trim().min(3).max(300)}).strict().refine(v=>v.fim>v.inicio,'Fim deve ser posterior ao início.')).max(100).default([]),
}).strict()
export type OperacaoConfig=z.infer<typeof operacaoSchema>
export const operacaoPadrao=operacaoSchema.parse({})
export const mensagemSuspensao='Agendamentos online temporariamente indisponíveis. Nenhuma nova cobrança de agendamento será iniciada pelo site. Entre em contato com a equipe.'
export function limiteOperacional(config:OperacaoConfig,inicio:Date,fim:Date,ocupados:Array<{dataHora:Date;duracaoMinutos:number|null}>){
 const buffer=config.intervaloMinutos*60000
 const end=fim.getTime()+buffer
 if(config.bloqueios.some(b=>new Date(b.inicio).getTime()<end&&new Date(b.fim).getTime()>inicio.getTime()))return 'Horário bloqueado pela operação.'
 const dia=(d:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(d)
 if(config.limiteDiario!==null&&ocupados.filter(a=>dia(a.dataHora)===dia(inicio)).length>=config.limiteDiario)return 'Capacidade diária esgotada.'
 // Sweep-line: overlapping intervals may not overlap one another. Ends precede starts.
 const eventos=ocupados.flatMap(a=>{
  const start=Math.max(inicio.getTime(),a.dataHora.getTime())
  const stop=Math.min(end,a.dataHora.getTime()+(a.duracaoMinutos??720)*60000+buffer)
  return stop>start?[{t:start,n:1},{t:stop,n:-1}]:[]
 }).sort((a,b)=>a.t-b.t||a.n-b.n)
 let n=1
 for(const e of eventos){n+=e.n;if(config.limiteSimultaneo!==null&&n>config.limiteSimultaneo)return 'Capacidade simultânea esgotada.'}
 return null
}
