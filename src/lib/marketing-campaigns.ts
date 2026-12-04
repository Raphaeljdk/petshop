import { createHmac, timingSafeEqual } from 'node:crypto'
import type { ManagementCampaign, Prisma } from '@prisma/client'
import { db } from './db'
import { paidSaleWhere } from './sales-policy'
import { diaSaoPaulo } from './agenda-servicos-dia'
import { isServiceProduct } from './product-stock'
const day = 86400000
export function unsubscribeToken(clienteId: string, channel: string) {
  const key = process.env.MATILHA_MARKETING_SIGNING_KEY
  if (!key || key.length < 32 || !['email', 'whatsapp'].includes(channel)) return null
  const body = Buffer.from(JSON.stringify([clienteId, channel])).toString('base64url')
  return body + '.' + createHmac('sha256', key).update(body).digest('base64url')
}
export function readUnsubscribe(t: string) {
  if (!/^[\w-]{1,400}\.[\w-]{43}$/.test(t)) return null
  try {
    const [id, channel] = JSON.parse(Buffer.from(t.split('.')[0], 'base64url').toString())
    if (typeof id !== 'string' || id.length > 140) return null
    const expected = unsubscribeToken(id, channel)
    return expected &&
      expected.length === t.length &&
      timingSafeEqual(Buffer.from(t), Buffer.from(expected))
      ? { id, channel: channel as 'email' | 'whatsapp' }
      : null
  } catch {
    return null
  }
}
export function unsubscribeUrl(id: string, channel: string) {
  const token = unsubscribeToken(id, channel),
    origin = process.env.MATILHA_PUBLIC_ORIGIN
  if (!token || !origin) return null
  try {
    const u = new URL(origin)
    if (u.protocol !== 'https:' || u.origin !== origin) return null
    return u.origin + '/preferencias/descadastrar?t=' + token
  } catch {
    return null
  }
}
export const marketingEnabled = () => process.env.MATILHA_MARKETING_APPROVED === 'true'
export async function campaignEvent(
  tx: Prisma.TransactionClient,
  c: ManagementCampaign,
  clienteId: string,
  now: Date,
): Promise<string | null> {
  const past = new Date(+now - day * c.days),
    future = new Date(+now + day * c.days)
  switch (c.trigger) {
    case 'sazonal':
      return c.id
    case 'carrinho': {
      const cart = await tx.managementCartSignal.findUnique({ where: { clienteId } })
      if (!cart || !cart.itemCount || cart.updatedAt > past) return null
      const purchased = await tx.venda.count({
        where: { ...paidSaleWhere, clienteId, createdAt: { gte: cart.updatedAt } },
      })
      return purchased ? null : cart.updatedAt.toISOString()
    }
    case 'renovacao': {
      const p = await tx.portalCarePlanRequest.findFirst({
        where: {
          clienteId,
          status: 'ativo',
          expiresAt: { gte: now, lte: future },
          cancelAtPeriodEnd: false,
        },
        select: { id: true, expiresAt: true },
        orderBy: { expiresAt: 'asc' },
      })
      return p ? p.id + '-' + p.expiresAt?.toISOString() : null
    }
    case 'banho':
    case 'avaliacao': {
      const visit = await tx.processo.findFirst({
        where: {
          pet: { clienteId },
          status: 'finalizado',
          fimAtendimento: { not: null },
          ...(c.trigger === 'banho' ? { servico: { contains: 'banho', mode: 'insensitive' } } : {}),
        },
        orderBy: { fimAtendimento: 'desc' },
        select: { id: true, fimAtendimento: true },
      })
      if (!visit?.fimAtendimento) return null
      if (c.trigger === 'avaliacao') return visit.fimAtendimento >= past ? visit.id : null
      return visit.fimAtendimento <= past &&
        !(await tx.agendamento.count({
          where: { clienteId, dataHora: { gte: now }, status: { in: ['agendado', 'confirmado'] } },
        }))
        ? visit.id
        : null
    }
    case 'inativos':
    case 'recompra': {
      const sale = await tx.venda.findFirst({
        where: {
          ...paidSaleWhere,
          clienteId,
          ...(c.trigger === 'recompra' ? { itens: { some: { produtoId: c.targetId } } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, createdAt: true },
      })
      if (!sale || sale.createdAt > past) return null
      if (
        c.trigger === 'inativos' &&
        (await tx.processo.count({ where: { pet: { clienteId }, fimAtendimento: { gte: past } } }))
      )
        return null
      return sale.id
    }
    case 'aniversario': {
      const stamp = diaSaoPaulo(now),
        [pets, profiles] = await Promise.all([
          tx.pet.findMany({
            where: { clienteId, ativo: true },
            select: { id: true, nascimento: true },
          }),
          tx.customerPetProfile.findMany({
            where: { clienteId, birthday: { not: null } },
            select: { petKey: true, birthday: true },
          }),
        ])
      const dates = new Map(pets.map((p) => [p.id, p.nascimento?.toISOString().slice(0, 10)]))
      for (const p of profiles)
        if (p.petKey.startsWith('zetta:') || dates.has(p.petKey))
          dates.set(p.petKey, p.birthday || undefined)
      return [...dates.values()].some((v) => v && v < stamp && v.slice(5) === stamp.slice(5))
        ? stamp
        : null
    }
    case 'cupom': {
      if (
        !process.env.MATILHA_CUPONS_PUBLICOS?.split(',')
          .map((v) => v.trim())
          .includes(c.targetId)
      )
        return null
      const coupon = await tx.cupom.findFirst({
        where: {
          codigo: c.targetId,
          ativo: true,
          AND: [
            { OR: [{ inicioEm: null }, { inicioEm: { lte: now } }] },
            { OR: [{ fimEm: null }, { fimEm: { gte: now } }] },
          ],
        },
        select: {
          id: true,
          limiteUsos: true,
          _count: { select: { usos: true } },
          usos: { where: { clienteId }, take: 1 },
        },
      })
      return coupon &&
        !coupon.usos.length &&
        (coupon.limiteUsos === null || coupon._count.usos < coupon.limiteUsos)
        ? coupon.id
        : null
    }
    case 'oferta':
    case 'lancamento': {
      const p = await tx.produto.findFirst({
        where: { id: c.targetId, ativo: true, estoque: { gt: 0 } },
        select: {
          id: true,
          nome: true,
          categoria: true,
          preco: true,
          precoPromo: true,
          createdAt: true,
        },
      })
      if (!p || isServiceProduct(p)) return null
      return (
        c.trigger === 'oferta'
          ? p.precoPromo != null && p.precoPromo > 0 && p.precoPromo < p.preco
          : p.createdAt >= past
      )
        ? p.id
        : null
    }
    default:
      return null
  }
}
export async function enqueueMarketing(now = new Date()) {
  if (!marketingEnabled() || !unsubscribeUrl('verificacao', 'email')) return 0
  const campaigns = await db.managementCampaign.findMany({
    where: { active: true, startsAt: { lte: now }, endsAt: { gt: now } },
    orderBy: { id: 'asc' },
  })
  let queued = 0
  for (const c of campaigns) {
    const channel = c.channel === 'email' ? 'marketingEmail' : 'marketingWhatsapp'
    const rows = await db.portalClientPreferences.findMany({
      where: { [channel]: true, ...(c.cursor ? { clienteId: { gt: c.cursor } } : {}) },
      orderBy: { clienteId: 'asc' },
      take: 25,
      select: { clienteId: true },
    })
    for (const { clienteId } of rows) {
      queued += await db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'marketing:' + clienteId}))`
        const prefs = await tx.portalClientPreferences.findUnique({ where: { clienteId } })
        if (
          !prefs?.[channel] ||
          !(await tx.cliente.count({ where: { id: clienteId, ativo: true } }))
        )
          return 0
        const recent = await tx.portalMessageDelivery.count({
          where: {
            clienteId,
            kind: { startsWith: 'marketing:' },
            status: { in: ['pendente', 'enviando', 'enviado'] },
            createdAt: { gte: new Date(+now - day * c.frequencyDays) },
          },
        })
        if (recent) return 0
        const event = await campaignEvent(tx, c, clienteId, now)
        if (!event) return 0
        return (
          await tx.portalMessageDelivery.createMany({
            data: [
              {
                uniqueKey: ['marketing', c.id, clienteId, event, c.channel].join(':'),
                clienteId,
                channel: c.channel,
                kind: 'marketing:' + c.id,
                text: c.message,
              },
            ],
            skipDuplicates: true,
          })
        ).count
      })
    }
    await db.managementCampaign.updateMany({
      where: { id: c.id, cursor: c.cursor },
      data: { cursor: rows.length === 25 ? rows[24].clienteId : null },
    })
  }
  return queued
}
export async function marketingDeliveryAllowed(
  kind: string,
  clienteId: string,
  channel: string,
  now = new Date(),
) {
  if (!marketingEnabled() || !unsubscribeUrl(clienteId, channel)) return false
  const c = await db.managementCampaign.findFirst({
    where: {
      id: kind.slice('marketing:'.length),
      channel,
      active: true,
      startsAt: { lte: now },
      endsAt: { gt: now },
    },
  })
  if (!c) return false
  const prefs = await db.portalClientPreferences.findUnique({ where: { clienteId } })
  if (!(channel === 'email' ? prefs?.marketingEmail : prefs?.marketingWhatsapp)) return false
  return !!(await campaignEvent(db, c, clienteId, now))
}
