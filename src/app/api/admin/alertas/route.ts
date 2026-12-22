import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { AuthError, authFailure, authJson } from '@/lib/auth-http'
import { gravataAtivaWhere, type AdminAlert } from '@/lib/admin-requests'

export async function GET() {
  try {
    const user = await getUsuarioLogado()
    if (!user) throw new AuthError('Entre na sua conta.', 401)
    if (user.role !== 'ADMIN') throw new AuthError('Acesso permitido apenas à administração.', 403)
    const gravatas = {...gravataAtivaWhere, gravataVistaEm:null}
    const bookings = {status:'solicitado',pagamentoOnlineObrigatorio:false}
    const blog = {blogStatus:'pendente', blogConsentAt:{not:null}}
    const portal = {status:'solicitado'}
    const vales = {status:{in:['solicitado','aguardando_pagamento']}}
    const newest = {createdAt:'desc' as const}
    const [gravatasCount, gravata, bookingCount, booking, blogCount, story,
      planCount, plan, giftCount, gift] = await Promise.all([
      db.bookingRequest.count({where:gravatas}),
      db.bookingRequest.findFirst({where:gravatas, select:{id:true}, orderBy:newest}),
      db.bookingRequest.count({where:bookings}),
      db.bookingRequest.findFirst({where:bookings, select:{id:true}, orderBy:newest}),
      db.portalPetMemory.count({where:blog}),
      db.portalPetMemory.findFirst({where:blog, select:{id:true}, orderBy:newest}),
      db.portalCarePlanRequest.count({where:portal}),
      db.portalCarePlanRequest.findFirst({where:portal, select:{id:true,createdAt:true}, orderBy:newest}),
      db.portalGiftRequest.count({where:vales}),
      db.portalGiftRequest.findFirst({where:vales, select:{id:true,createdAt:true}, orderBy:newest}),
    ])
    const latestPortal = !plan ? gift : !gift ? plan : plan.createdAt > gift.createdAt ? plan : gift
    const alerts: AdminAlert[] = [
      {tab:'gravatas', title:'Novas personalizações de gravatas', count:gravatasCount, newestId:gravata?.id??null},
      {tab:'solicitacoes', title:'Solicitações de agendamento', count:bookingCount, newestId:booking?.id??null},
      {tab:'blog', title:'Histórias aguardando aprovação', count:blogCount, newestId:story?.id??null},
      {tab:'servicos-portal', title:giftCount ? 'Vales sem pagamento confirmado ('+giftCount+') e planos ('+planCount+')' : 'Pedidos de planos', count:planCount+giftCount, newestId:latestPortal?.id??null},
    ]
    return authJson({alerts})
  } catch(error) { return authFailure(error) }
}
