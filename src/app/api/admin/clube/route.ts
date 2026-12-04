import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-helpers'
import { AuthError } from '@/lib/auth-http'
import { experienceBody, experienceError } from '@/lib/customer-experience'
import {
  clubApproved,
  grantAmount,
  milestoneInput,
  ruleInput,
} from '@/lib/club-policy'
import { lockClub } from '@/lib/club-ledger'

const id = z.string().min(1).max(120),
  reason = z.string().trim().min(5).max(300)
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('rule'), rule: ruleInput }).strict(),
  z
    .object({ action: z.literal('milestone'), milestone: milestoneInput })
    .strict(),
  z
    .object({
      action: z.literal('status'),
      kind: z.enum(['rule', 'milestone']),
      id,
      enabled: z.boolean(),
    })
    .strict(),
  z
    .object({
      action: z.literal('grant'),
      ruleId: id,
      clienteId: id,
      reference: id,
      reason,
    })
    .strict(),
  z.object({ action: z.literal('reverse'), entryId: id, reason }).strict(),
])
async function administrator() {
  const u = await getUsuarioLogado()
  if (u?.role !== 'ADMIN') throw new AuthError('Acesso restrito à gestão.', 403)
  return u
}
export async function GET() {
  try {
    await administrator()
    const [rules, milestones] = await Promise.all([
      db.clubRule.findMany({ orderBy: { createdAt: 'desc' } }),
      db.clubMilestone.findMany({ orderBy: { points: 'asc' } }),
    ])
    return NextResponse.json(
      { approved: clubApproved(), rules, milestones },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (e) {
    return experienceError(e)
  }
}
export async function POST(req: NextRequest) {
  try {
    const staff = await administrator(),
      data = input.parse(await experienceBody(req)),
      now = new Date()
    const result = await db.$transaction(async (tx) => {
      if (data.action === 'rule') {
        if (
          data.rule.productId &&
          !(await tx.produto.count({ where: { id: data.rule.productId } }))
        )
          throw new AuthError('Produto não cadastrado.', 400)
        if (
          data.rule.category &&
          !(await tx.produto.count({
            where: { categoria: data.rule.category },
          }))
        )
          throw new AuthError('Categoria não cadastrada.', 400)
        return tx.clubRule.create({
          data: { ...data.rule, createdBy: staff.id },
        })
      }
      if (data.action === 'milestone')
        return tx.clubMilestone.create({
          data: { ...data.milestone, createdBy: staff.id },
        })
      if (data.action === 'status') {
        if (data.enabled && !clubApproved())
          throw new AuthError(
            'A publicação depende de aprovação comercial do clube.',
            409,
          )
        const changed =
          data.kind === 'rule'
            ? await tx.clubRule.updateMany({
                where: {
                  id: data.id,
                  endsAt: null,
                  ...(data.enabled
                    ? { startsAt: null }
                    : { startsAt: { not: null } }),
                },
                data: data.enabled
                  ? { startsAt: now, approvedBy: staff.id }
                  : { endsAt: now, stoppedBy: staff.id },
              })
            : await tx.clubMilestone.updateMany({
                where: {
                  id: data.id,
                  retiredAt: null,
                  ...(data.enabled
                    ? { publishedAt: null }
                    : { publishedAt: { not: null } }),
                },
                data: data.enabled
                  ? { publishedAt: now, approvedBy: staff.id }
                  : { retiredAt: now, retiredBy: staff.id },
              })
        if (!changed.count)
          throw new AuthError(
            'A configuração já foi alterada. Atualize a página.',
            409,
          )
        return { saved: true }
      }
      if (data.action === 'reverse') {
        const entry = await tx.clubEntry.findUnique({
          where: { id: data.entryId },
        })
        if (!entry) throw new AuthError('Lançamento não encontrado.', 404)
        await lockClub(tx, entry.clienteId)
        return tx.clubReversal.upsert({
          where: { entryId: entry.id },
          create: {
            entryId: entry.id,
            reason: data.reason,
            operator: staff.id,
          },
          update: {},
        })
      }
      if (!clubApproved())
        throw new AuthError('Créditos adicionais aguardam aprovação.', 409)
      await lockClub(tx, data.clienteId)
      const rule = await tx.clubRule.findFirst({
        where: {
          id: data.ruleId,
          startsAt: { lte: now },
          endsAt: null,
          source: { in: ['campanha', 'administrador'] },
        },
      })
      if (
        !rule ||
        !(await tx.cliente.count({
          where: { id: data.clienteId, ativo: true },
        }))
      )
        throw new AuthError('Cliente ou regra indisponível.', 409)
      const amount = grantAmount(rule, 0)
      if (!amount)
        throw new AuthError('A regra não concede crédito para esta ação.', 409)
      return tx.clubEntry.upsert({
        where: {
          ruleId_clienteId_sourceKey: {
            ruleId: rule.id,
            clienteId: data.clienteId,
            sourceKey: data.reference,
          },
        },
        create: {
          ruleId: rule.id,
          clienteId: data.clienteId,
          sourceKey: data.reference,
          amount,
          basisCents: 0,
          happenedAt: now,
          reason: data.reason,
          operator: staff.id,
          expiresAt: rule.validDays
            ? new Date(+now + rule.validDays * 86400000)
            : null,
        },
        update: {},
      })
    })
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (e) {
    return experienceError(e)
  }
}
