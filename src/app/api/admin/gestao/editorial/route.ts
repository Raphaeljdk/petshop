import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { AuthError } from '@/lib/auth-http'
import { experienceBody } from '@/lib/customer-experience'
import { manager, privateJson, managementError } from '@/lib/management-access'
import { editor, automation } from '@/lib/management-policy'
const id = z.string().min(1).max(120),
  kind = z.enum(['edicao', 'campanha'])
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('edicao'), settings: editor }).strict(),
  z.object({ action: z.literal('campanha'), settings: automation }).strict(),
  z
    .object({
      action: z.literal('publicar'),
      kind,
      id,
      start: z.string().datetime(),
      end: z.string().datetime().nullable(),
    })
    .strict(),
  z.object({ action: z.literal('encerrar'), kind, id }).strict(),
])
export async function GET() {
  try {
    await manager()
    const [editions, campaigns] = await Promise.all([
      db.managementEdition.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
      db.managementCampaign.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    ])
    return privateJson({
      editions,
      campaigns,
      enabled: process.env.MATILHA_MARKETING_APPROVED === 'true',
    })
  } catch (e) {
    return managementError(e)
  }
}
export async function POST(req: NextRequest) {
  try {
    const u = await manager(),
      d = input.parse(await experienceBody(req)),
      now = new Date()
    return privateJson(
      await db.$transaction(async (tx) => {
        if (d.action === 'edicao') {
          const s = d.settings,
            ids = [
              ...new Set(
                [s.bannerProductId, ...s.featured, ...Object.values(s.mascotProducts)].filter(
                  (v): v is string => !!v,
                ),
              ),
            ]
          if (ids.length !== (await tx.produto.count({ where: { id: { in: ids }, ativo: true } })))
            throw new AuthError('Selecione produtos ativos do catálogo.', 400)
          const r = await tx.managementEdition.create({
            data: { title: s.title, content: s, author: u.id },
          })
          await tx.managementAudit.create({
            data: {
              actor: u.id,
              record: r.id,
              action: 'rascunho_vitrine',
              after: { title: s.title },
            },
          })
          return { id: r.id }
        }
        if (d.action === 'campanha') {
          const s = d.settings
          if (
            ['lancamento', 'recompra', 'oferta'].includes(s.trigger) &&
            !(await tx.produto.count({ where: { id: s.targetId, ativo: true } }))
          )
            throw new AuthError('Produto indisponível.', 400)
          if (
            s.trigger === 'cupom' &&
            (!process.env.MATILHA_CUPONS_PUBLICOS?.split(',')
              .map((v) => v.trim())
              .includes(s.targetId) ||
              !(await tx.cupom.count({ where: { codigo: s.targetId, ativo: true } })))
          )
            throw new AuthError('Informe um cupom público válido.', 400)
          const r = await tx.managementCampaign.create({
            data: {
              ...s,
              startsAt: new Date(s.startsAt),
              endsAt: new Date(s.endsAt),
              author: u.id,
            },
          })
          await tx.managementAudit.create({
            data: {
              actor: u.id,
              record: r.id,
              action: 'rascunho_campanha',
              after: { trigger: s.trigger, channel: s.channel },
            },
          })
          return { id: r.id }
        }
        const publish = d.action === 'publicar'
        if (publish && d.end && (new Date(d.end) <= new Date(d.start) || new Date(d.end) <= now))
          throw new RangeError('Escolha um período válido.')
        if (publish && d.kind === 'campanha' && process.env.MATILHA_MARKETING_APPROVED !== 'true')
          throw new AuthError('Ativação depende de aprovação comercial.', 409)
        const op =
          d.kind === 'edicao'
            ? await tx.managementEdition.updateMany({
                where: { id: d.id, withdrawnAt: null, publishedAt: publish ? null : { not: null } },
                data: publish
                  ? {
                      publishedAt: now,
                      startsAt: new Date(d.start),
                      endsAt: d.end ? new Date(d.end) : null,
                    }
                  : { withdrawnAt: now },
              })
            : await tx.managementCampaign.updateMany({
                where: { id: d.id, active: !publish, ...(publish ? { endsAt: { gt: now } } : {}) },
                data: { active: publish },
              })
        if (!op.count) throw new AuthError('A edição ou campanha já foi alterada.', 409)
        await tx.managementAudit.create({
          data: {
            actor: u.id,
            action: (publish ? 'publicar_' : 'encerrar_') + d.kind,
            record: d.id,
            after: { published: publish },
          },
        })
        return { saved: true }
      }),
    )
  } catch (e) {
    return managementError(e)
  }
}
