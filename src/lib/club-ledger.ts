import type { Prisma } from '@prisma/client'
import { clubEvents } from './club-sources'
import { clubApproved, grantAmount } from './club-policy'

type Tx = Prisma.TransactionClient
export async function lockClub(tx: Tx, clienteId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${clienteId}))`
}
export async function syncClub(tx: Tx, clienteId: string, now = new Date()) {
  const rules = await tx.clubRule.findMany({
    where: {
      startsAt: { lte: now },
      source: { notIn: ['campanha', 'administrador'] },
    },
  })
  for (const rule of rules) {
    const events = await clubEvents(tx, clienteId, rule, now)
    const live = new Set(events.map((event) => event.key))
    const previous = await tx.clubEntry.findMany({
      where: { ruleId: rule.id, clienteId, reversal: null },
      select: { id: true, sourceKey: true },
    })
    if (clubApproved()) {
      const credits = events.flatMap((e) => {
        const amount = grantAmount(rule, e.basis)
        return amount > 0
          ? [
              {
                ruleId: rule.id,
                clienteId,
                sourceKey: e.key,
                amount,
                basisCents: e.basis,
                happenedAt: e.at,
                expiresAt: rule.validDays
                  ? new Date(+e.at + rule.validDays * 86400000)
                  : null,
              },
            ]
          : []
      })
      if (credits.length)
        await tx.clubEntry.createMany({ data: credits, skipDuplicates: true })
    }
    if (rule.source === 'aniversario') continue
    const reversals = previous
      .filter((e) => !live.has(e.sourceKey))
      .map((e) => ({
        entryId: e.id,
        reason: 'A origem deixou de atender às condições da regra.',
      }))
    if (reversals.length)
      await tx.clubReversal.createMany({
        data: reversals,
        skipDuplicates: true,
      })
  }
}
export async function clubBalances(
  tx: Tx,
  clienteId: string,
  now = new Date(),
) {
  const entries = await tx.clubEntry.findMany({
    where: { clienteId },
    orderBy: [
      { expiresAt: { sort: 'asc', nulls: 'last' } },
      { createdAt: 'asc' },
      { id: 'asc' },
    ],
    include: {
      rule: {
        select: {
          title: true,
          asset: true,
          minUseCents: true,
          maxUseCents: true,
        },
      },
      reversal: { select: { createdAt: true, reason: true } },
      allocations: { select: { amount: true } },
    },
  })
  const totals = { pointsEarned: 0, cashback: 0, credit: 0 }
  const lots: { id: string; remaining: number }[] = []
  const history = entries
    .map((e) => {
      const spent = e.allocations.reduce((sum, a) => sum + a.amount, 0)
      const expired = e.expiresAt !== null && +e.expiresAt <= +now
      const remaining = e.reversal || expired ? 0 : e.amount - spent
      if (e.rule.asset === 'pontos') {
        totals.pointsEarned += e.reversal ? 0 : remaining + spent
        if (remaining > 0) lots.push({ id: e.id, remaining })
      } else if (e.rule.asset === 'cashback') totals.cashback += remaining
      else totals.credit += remaining
      return {
        id: e.id,
        title: e.rule.title,
        asset: e.rule.asset,
        amount: e.amount,
        remaining,
        spent,
        date: e.happenedAt,
        expiresAt: e.expiresAt,
        status: e.reversal
          ? 'estornado'
          : expired
            ? 'vencido'
            : remaining === 0
              ? 'utilizado'
              : 'disponivel',
        minUseCents: e.rule.minUseCents,
        maxUseCents: e.rule.maxUseCents,
        reversal: e.reversal,
      }
    })
    .sort((a, b) => +b.date - +a.date || a.id.localeCompare(b.id))
  return { ...totals, lots, history }
}
export function pointAllocations(
  lots: { id: string; remaining: number }[],
  points: number,
  redemptionId: string,
) {
  const records: { entryId: string; redemptionId: string; amount: number }[] =
    []
  for (const lot of lots) {
    if (points <= 0) break
    const amount = Math.min(points, lot.remaining)
    records.push({ entryId: lot.id, redemptionId, amount })
    points -= amount
  }
  return records
}
