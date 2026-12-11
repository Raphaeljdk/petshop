import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { AuthError, authFailure, authJson, readAuthBody } from '@/lib/auth-http'
import { gravataWhere, gravataAtivaWhere, gravataPaymentLabel } from '@/lib/admin-requests'

async function requireAdmin() {
  const user = await getUsuarioLogado()
  if (!user) throw new AuthError('Entre na sua conta.', 401)
  if (user.role !== 'ADMIN') throw new AuthError('Acesso permitido apenas à administração.', 403)
  return user
}
const summary = {
  id: true, petName: true, service: true, clienteId: true,
  desiredAt: true, createdAt: true, status: true, gravataNome: true, gravataIdeia: true,
  gravataPrecoCentavos: true, servicoPrecoCentavos: true, sinalCentavos: true,
  gravataWhatsStatus: true, gravataVistaEm: true, gravataConcluidaEm: true,
  cliente: { select: { nome: true, telefone: true } },
  pagamentoVenda: { select: { status: true, mercadoPagoStatus: true, mercadoPagoId: true, clienteId: true, total: true } },
} as const

export async function GET(req: NextRequest) {
  try {
    await requireAdmin()
    const id = req.nextUrl.searchParams.get('id')
    if (id) {
      const item = await db.bookingRequest.findFirst({where: {...gravataWhere, id}, select: {...summary, gravataFoto: true}})
      if (!item) throw new AuthError('Personalização não encontrada.', 404)
      const {pagamentoVenda, clienteId, ...data} = item
      return authJson({item: {...data, pagamento: gravataPaymentLabel(item)}})
    }
    const filter = req.nextUrl.searchParams.get('filter') === 'historico' ? 'historico' : 'pendentes'
    const page = Math.max(1, Math.min(10000, Number(req.nextUrl.searchParams.get('page')) || 1))
    const safePage = Math.floor(page)
    const where = filter === 'pendentes' ? gravataAtivaWhere : gravataWhere
    const [items, total] = await Promise.all([
      db.bookingRequest.findMany({where, select: summary, orderBy: [{createdAt: 'desc'}, {id:'desc'}], skip: (safePage-1)*20, take: 20}),
      db.bookingRequest.count({where}),
    ])
    return authJson({items: items.map(item => {
      const {pagamentoVenda, clienteId, ...data} = item
      return {...data, pagamento: gravataPaymentLabel(item)}
    }), total, page: safePage})
  } catch (error) { return authFailure(error) }
}
const actionSchema = z.object({id: z.string().min(1).max(100), action: z.enum(['visualizar','concluir','reabrir'])}).strict()

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAdmin()
    const parsed = actionSchema.safeParse(await readAuthBody(req))
    if (!parsed.success) throw new AuthError('Ação inválida.')
    const {id, action} = parsed.data
    await db.$transaction(async tx => {
      const now = new Date()
      const changed = await tx.bookingRequest.updateMany({
        where: {...gravataWhere, id, ...(action === 'visualizar' ? {gravataVistaEm:null} : {status:{in:['solicitado','confirmado']}, gravataConcluidaEm: action === 'concluir' ? null : {not:null}})},
        data: action === 'visualizar' ? {gravataVistaEm:now} : action === 'concluir' ? {gravataVistaEm:now, gravataConcluidaEm:now} : {gravataConcluidaEm:null},
      })
      if (!changed.count && action !== 'visualizar') throw new AuthError('A solicitação mudou. Atualize a lista.', 409)
      if (changed.count) await tx.managementAudit.create({data:{actor:admin.id, record:id, action:'gravata_'+action, after:{action}}})
    })
    return authJson({success:true})
  } catch(error) { return authFailure(error) }
}
