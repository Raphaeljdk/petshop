import {NextRequest} from 'next/server'
import {Prisma} from '@prisma/client'
import {z} from 'zod'
import {db} from '@/lib/db'
import {manager,privateJson,managementError} from '@/lib/management-access'
import {diaBrasilia} from '@/lib/agenda-horarios-portal'
import {pedidoStatuses} from '@/lib/pedidos-policy'
import {diaAgendaSchema} from '@/lib/agenda-servicos-dia'
export const dynamic='force-dynamic'
export async function GET(req:NextRequest){try{
 await manager()
 const q=req.nextUrl.searchParams
 const page=z.coerce.number().int().min(1).max(10000).parse(q.get('pagina')||1)
 const categoria=z.enum(['todos','agendamento','produto','pacote','vale','personalizacao','imagem']).parse(q.get('categoria')||'todos')
 const status=z.enum(['todos',...pedidoStatuses]).parse(q.get('status')||'todos')
 const busca=z.string().trim().max(100).parse(q.get('busca')||'')
 const from=diaAgendaSchema.parse(q.get('inicio')||diaBrasilia(new Date(Date.now()-29*86400000)))
 const to=diaAgendaSchema.parse(q.get('fim')||diaBrasilia(new Date()))
 const inicio=new Date(from+'T00:00:00-03:00'),fim=new Date(+new Date(to+'T00:00:00-03:00')+86400000)
 if(fim<=inicio||+fim-+inicio>366*86400000)throw new RangeError('Selecione até 366 dias.')
 const rows=await db.$queryRaw(Prisma.sql`
 WITH pedidos AS (
 SELECT b.id,'agendamento'::text AS tipo,c.nome AS cliente,b."petName" AS pet,b.service AS servico,b."desiredAt" AS horario,b."createdAt",(b."servicoPrecoCentavos"+b."gravataPrecoCentavos")::int AS "valorCentavos",
 CASE WHEN v."mercadoPagoStatus" IN ('refunded','partially_refunded') THEN 'estornados' WHEN b.status IN ('cancelado','recusado') THEN 'cancelados' WHEN p.status='finalizado' THEN 'concluidos' WHEN p.status='em_andamento' THEN 'em_andamento' WHEN b.status='confirmado' THEN 'confirmados' WHEN b."pagamentoOnlineObrigatorio" THEN 'aguardando_pagamento' ELSE 'novos' END AS status,
 CASE WHEN v."mercadoPagoStatus" IN ('refunded','partially_refunded') THEN 'Estorno — conciliar' WHEN v.status='concluida' AND v."mercadoPagoStatus"='approved' AND v."mercadoPagoId" IS NOT NULL AND v."mercadoPagoId" !~* '^SIM[-_]' THEN CASE WHEN b."sinalCentavos" IS NOT NULL THEN 'Sinal pago — conferir saldo na comanda' ELSE 'Pagamento integral confirmado' END ELSE 'Pagamento não confirmado' END AS financeiro,
 p.id AS "processoId",(b."gravataNome" IS NOT NULL OR b."gravataFoto" IS NOT NULL) AS personalizacao,(b."gravataFoto" IS NOT NULL) AS imagem
 FROM "BookingRequest" b JOIN "Cliente" c ON c.id=b."clienteId" LEFT JOIN "Venda" v ON v.id=b."pagamentoVendaId" LEFT JOIN "Processo" p ON p."bookingRequestId"=b.id
 WHERE b."createdAt">=${inicio} AND b."createdAt"<${fim}
 UNION ALL
 SELECT v.id,'produto',coalesce(c.nome,'Cliente não vinculado'),pet.nome,'Pedido de produtos',NULL,v."createdAt",round(v.total*100)::int,
 CASE WHEN v."mercadoPagoStatus" IN ('refunded','partially_refunded') THEN 'estornados' WHEN v.status='cancelada' THEN 'cancelados' WHEN v.status='pendente' THEN 'aguardando_pagamento' WHEN v."statusEntrega"='entregue' THEN 'concluidos' WHEN v."statusEntrega" IN ('enviada','enviado','em_transito','separando') THEN 'em_andamento' ELSE 'aguardando_atendimento' END,
 CASE WHEN v."mercadoPagoStatus" IN ('refunded','partially_refunded') THEN 'Estorno — conciliar' WHEN v.status='concluida' AND ((v."mercadoPagoStatus"='approved' AND v."mercadoPagoId" IS NOT NULL AND v."mercadoPagoId" !~* '^SIM[-_]') OR v."posPagamentoId" IS NOT NULL) THEN 'Pagamento confirmado' ELSE 'Pagamento não confirmado' END,
 p.id,false,false FROM "Venda" v LEFT JOIN "Cliente" c ON c.id=v."clienteId" LEFT JOIN "Processo" p ON p.id=v."comandaProcessoId" LEFT JOIN "Pet" pet ON pet.id=p."petId"
 WHERE v.canal='site' AND v."createdAt">=${inicio} AND v."createdAt"<${fim} AND EXISTS(SELECT 1 FROM "ItemVenda" i WHERE i."vendaId"=v.id)
 UNION ALL
 SELECT r.id,'pacote',coalesce(c.nome,'Cliente não vinculado'),pet.nome,plan.title,NULL,r."createdAt",plan."priceCents",
 CASE WHEN r.status IN ('cancelado','recusado','cancelled') THEN 'cancelados' WHEN r.status='ativo' THEN 'confirmados' WHEN r.status IN ('concluido','expirado') THEN 'concluidos' ELSE 'novos' END,
 CASE WHEN EXISTS(SELECT 1 FROM "PortalCarePlanPayment" pp WHERE pp."requestId"=r.id AND pp.status='approved' AND pp."paidAt" IS NOT NULL) THEN 'Parcela confirmada — conferir plano' WHEN r."approvedAt" IS NOT NULL AND r."paymentReference" IS NOT NULL THEN 'Conciliação manual registrada' ELSE 'Pagamento não confirmado' END,
 NULL,false,false FROM "PortalCarePlanRequest" r JOIN "PortalCarePlan" plan ON plan.id=r."planId" LEFT JOIN "Cliente" c ON c.id=r."clienteId" LEFT JOIN "Pet" pet ON pet.id=r."petKey"
 WHERE r."createdAt">=${inicio} AND r."createdAt"<${fim}
 UNION ALL
 SELECT g.id,'vale',coalesce(c.nome,'Cliente não vinculado'),NULL,'Vale-presente',NULL,g."createdAt",g."amountCents",
 CASE WHEN g.status IN ('cancelado','recusado') THEN 'cancelados' WHEN g."paidAt" IS NOT NULL THEN 'concluidos' ELSE 'novos' END,
 CASE WHEN g."paidAt" IS NOT NULL AND g."paymentReference" IS NOT NULL THEN 'Conciliação manual registrada' ELSE 'Pagamento não confirmado' END,
 NULL,false,false FROM "PortalGiftRequest" g LEFT JOIN "Cliente" c ON c.id=g."clienteId" WHERE g."createdAt">=${inicio} AND g."createdAt"<${fim}
 ) SELECT *,count(*) OVER()::int AS total FROM pedidos
 WHERE (${status}='todos' OR status=${status})
 AND (${categoria}='todos' OR tipo=${categoria} OR (${categoria}='personalizacao' AND personalizacao) OR (${categoria}='imagem' AND imagem))
 AND (${busca}='' OR cliente ILIKE '%'||${busca}||'%' OR pet ILIKE '%'||${busca}||'%' OR id=${busca})
 ORDER BY "createdAt" DESC,id DESC LIMIT 30 OFFSET ${(page-1)*30}`)
 return privateJson({items:rows,pagina:page,porPagina:30,origem:'site',inicio:from,fim:to})
}catch(e){return managementError(e)}}
