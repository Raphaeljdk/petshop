import {NextRequest} from 'next/server'
import {z} from 'zod'
import {db} from '@/lib/db'
import {manager,privateJson,managementError} from '@/lib/management-access'
import {diaBrasilia} from '@/lib/agenda-horarios-portal'
export const dynamic='force-dynamic'
export async function GET(req:NextRequest){try{
 await manager()
 const q=req.nextUrl.searchParams
 const schema=z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
 const from=schema.parse(q.get('inicio')||diaBrasilia(new Date()))
 const to=schema.parse(q.get('fim')||from)
 const inicio=new Date(from+'T00:00:00-03:00'),fim=new Date(new Date(to+'T00:00:00-03:00').getTime()+86400000)
 if(!Number.isFinite(+inicio)||!Number.isFinite(+fim)||diaBrasilia(inicio)!==from||diaBrasilia(new Date(+fim-1))!==to||fim<=inicio||+fim-+inicio>366*86400000)throw new RangeError('Informe um período válido de até 366 dias.')
 const range={gte:inicio,lt:fim}
 const realPayment={status:'concluida',mercadoPagoStatus:'approved',mercadoPagoId:{not:null},NOT:[{mercadoPagoId:{startsWith:'SIM-',mode:'insensitive' as const}},{mercadoPagoId:{startsWith:'SIM_',mode:'insensitive' as const}}]}
 const [cadastros,reservas,confirmados,pagos,cancelados,visitas,receita,servicos,diario]=await Promise.all([
 db.cliente.count({where:{createdAt:range}}),
 db.bookingRequest.count({where:{createdAt:range}}),
 db.bookingRequest.count({where:{createdAt:range,status:'confirmado'}}),
 db.bookingRequest.count({where:{createdAt:range,pagamentoVenda:{is:realPayment}}}),
 db.bookingRequest.count({where:{createdAt:range,status:{in:['cancelado','recusado']}}}),
 db.managementVisit.count({where:{day:range}}),
 db.venda.aggregate({where:{canal:'site',createdAt:range,...realPayment},_sum:{total:true}}),
 db.bookingRequest.groupBy({by:['service'],where:{createdAt:range},_count:{_all:true},orderBy:{_count:{service:'desc'}},take:10}),
 db.$queryRaw<Array<{dia:string;cadastros:number;solicitacoes:number}>>`WITH dias AS (SELECT generate_series(${inicio}::timestamptz,${fim}::timestamptz-interval '1 day',interval '1 day') AS d), clientes AS (SELECT ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')::date AS dia,count(*)::int AS n FROM "Cliente" WHERE "createdAt">=${inicio} AND "createdAt"<${fim} GROUP BY 1), reservas AS (SELECT ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')::date AS dia,count(*)::int AS n FROM "BookingRequest" WHERE "createdAt">=${inicio} AND "createdAt"<${fim} GROUP BY 1) SELECT to_char(d AT TIME ZONE 'America/Sao_Paulo','YYYY-MM-DD') AS dia,coalesce(c.n,0)::int AS cadastros,coalesce(r.n,0)::int AS solicitacoes FROM dias LEFT JOIN clientes c ON c.dia=(d AT TIME ZONE 'America/Sao_Paulo')::date LEFT JOIN reservas r ON r.dia=(d AT TIME ZONE 'America/Sao_Paulo')::date ORDER BY d`
 ])
 return privateJson({inicio:from,fim:to,cadastros,reservas,confirmados,pagos,cancelados,visitasRegistradas:visitas||null,receitaPedidosCriados:receita._sum.total??0,servicos:servicos.map(s=>({servico:s.service,total:s._count._all})),diario,visitantesUnicos:null,pageviews:null,conversao:null,dispositivos:null,origens:null,limitacao:'Cadastros incluem todos os canais. Reservas e pagamentos são o estado atual das solicitações criadas no período. Visitas registradas representam somente a medição consentida existente, não todos os acessos nem visitantes únicos. Sem integração histórica verificada com Vercel Web Analytics; ausência de registros não significa ausência de visitantes.'})
}catch(e){return managementError(e)}}
