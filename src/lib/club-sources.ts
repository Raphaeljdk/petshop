import type { ClubRule, Prisma } from '@prisma/client'
import { paidSaleWhere } from './sales-policy'
import { merchandiseBasis } from './club-policy'
type Tx = Prisma.TransactionClient
type Event = { key: string; at: Date; basis: number }
const dayInStore = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export async function clubEvents(
  tx: Tx,
  clienteId: string,
  rule: ClubRule,
  now: Date,
): Promise<Event[]> {
  if (!rule.startsAt) return []
  const date = {
    gte: rule.startsAt,
    lte: rule.endsAt && rule.endsAt < now ? rule.endsAt : now,
  }
  switch (rule.source) {
    case 'compra': {
      const sales = await tx.venda.findMany({
        where: { ...paidSaleWhere, clienteId, createdAt: date },
        select: {
          id: true,
          createdAt: true,
          total: true,
          valorFrete: true,
          itens: {
            select: {
              precoUnit: true,
              quantidade: true,
              produtoId: true,
              produto: { select: { categoria: true } },
            },
          },
        },
      })
      return sales.flatMap((s) => {
        const basis = merchandiseBasis(s.total, s.valorFrete, s.itens, rule)
        return basis > 0 ? [{ key: s.id, at: s.createdAt, basis }] : []
      })
    }
    case 'banho': {
      const rows = await tx.processo.findMany({
        where: {
          status: 'finalizado',
          fimAtendimento: date,
          pet: { clienteId },
          ...(rule.service ? { servico: rule.service } : {}),
          comandaPrincipalVenda: { is: { ...paidSaleWhere, clienteId } },
        },
        select: {
          id: true,
          fimAtendimento: true,
          valorServico: true,
          comandaPrincipalVenda: { select: { total: true, valorFrete: true } },
        },
      })
      return rows.map((row) => ({
        key: row.id,
        at: row.fimAtendimento!,
        basis: Math.max(
          0,
          Math.round(
            Math.min(
              row.valorServico,
              row.comandaPrincipalVenda!.total -
                (row.comandaPrincipalVenda!.valorFrete || 0),
            ) * 100,
          ),
        ),
      }))
    }
    case 'plano': {
      const rows = await tx.portalCarePlanPayment.findMany({
        where: { status: 'approved', paidAt: date, request: { clienteId } },
        select: { id: true, paidAt: true, amountCents: true },
      })
      const manual =
        rule.rateBps || rule.minimumCents
          ? []
          : await tx.portalCarePlanRequest.findMany({
              where: {
                clienteId,
                providerSubscriptionId: null,
                approvedAt: date,
                approvedByUserId: { not: null },
                paymentReference: { not: null },
                status: { in: ['ativo', 'expirado', 'esgotado'] },
              },
              select: {
                id: true,
                approvedAt: true,
                plan: { select: { priceCents: true } },
              },
            })
      return [
        ...rows.map((p) => ({
          key: p.id,
          at: p.paidAt!,
          basis: p.amountCents,
        })),
        ...manual.map((p) => ({
          key: 'manual/' + p.id,
          at: p.approvedAt!,
          basis: 0,
        })),
      ]
    }
    case 'indicacao': {
      const claims = await tx.portalReferralClaim.findMany({
        where: {
          inviterId: clienteId,
          status: 'beneficio_emitido',
          verifiedAt: date,
          qualifiedSaleId: { not: null },
        },
        select: {
          id: true,
          qualifiedSaleId: true,
          verifiedAt: true,
          invitedId: true,
        },
      })
      const sales = await tx.venda.findMany({
        where: {
          ...paidSaleWhere,
          id: { in: claims.map((c) => c.qualifiedSaleId!) },
        },
        select: { id: true, clienteId: true },
      })
      const owners = new Map(sales.map((s) => [s.id, s.clienteId]))
      return claims
        .filter((c) => owners.get(c.qualifiedSaleId!) === c.invitedId)
        .map((c) => ({ key: c.id, at: c.verifiedAt!, basis: 0 }))
    }
    case 'aniversario': {
      const pets = await tx.pet.findMany({
        where: { clienteId, ativo: true },
        select: { id: true, nascimento: true },
      })
      const profiles = await tx.customerPetProfile.findMany({
        where: { clienteId, birthday: { not: null } },
        select: { petKey: true, birthday: true },
      })
      const birth = new Map(
        pets.map((p) => [p.id, p.nascimento?.toISOString().slice(0, 10)]),
      )
      for (const p of profiles)
        if (p.petKey.startsWith('zetta:') || birth.has(p.petKey))
          birth.set(p.petKey, p.birthday!)
      const today = dayInStore.format(now),
        year = Number(today.slice(0, 4)),
        events: Event[] = []
      for (const [id, stamp] of birth) {
        if (!stamp) continue
        for (
          let y = Math.max(
            rule.startsAt.getUTCFullYear(),
            Number(stamp.slice(0, 4)) + 1,
          );
          y <= year;
          y++
        ) {
          const anniversary = y + '-' + stamp.slice(5, 10),
            at = new Date(anniversary + 'T00:00:00-03:00')
          if (
            at.toISOString().slice(0, 10) !== anniversary ||
            at < date.gte ||
            at > date.lte
          )
            continue
          events.push({ key: id + '/' + y, at, basis: 0 })
        }
      }
      return events
    }
    default:
      return []
  }
}
