import type { Prisma } from '@prisma/client'
import { loyaltyBalance } from './customer-experience'
import { clubBalances } from './club-ledger'

export async function readWallet(
  tx: Prisma.TransactionClient,
  clienteId: string,
  now = new Date(),
) {
  const [base, bonus, milestones, gifts, referrals, referral] =
    await Promise.all([
      loyaltyBalance(tx, clienteId),
      clubBalances(tx, clienteId, now),
      tx.clubMilestone.findMany({
        where: { publishedAt: { lte: now }, retiredAt: null },
        orderBy: [{ points: 'asc' }, { title: 'asc' }],
        select: {
          id: true,
          kind: true,
          title: true,
          description: true,
          points: true,
        },
      }),
      tx.portalGiftRequest.findMany({
        where: { clienteId },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          amountCents: true,
          balanceCents: true,
          status: true,
          expiresAt: true,
          redemptions: {
            select: { amountCents: true, status: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
      tx.portalReferralClaim.findMany({
        where: { inviterId: clienteId },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          status: true,
          verifiedAt: true,
          createdAt: true,
          rewardCouponId: true,
        },
      }),
      tx.portalReferral.findUnique({
        where: { clienteId },
        select: { code: true },
      }),
    ])
  const coupons = await tx.cupom.findMany({
    where: {
      OR: [
        { codigo: { in: base.redemptions.map((r) => r.couponCode) } },
        {
          id: {
            in: referrals.flatMap((r) =>
              r.rewardCouponId ? [r.rewardCouponId] : [],
            ),
          },
        },
      ],
    },
    orderBy: { createdAt: 'desc' },
    select: {
      codigo: true,
      valor: true,
      valorMinimo: true,
      tipoDesconto: true,
      fimEm: true,
      ativo: true,
      limiteUsos: true,
      _count: { select: { usos: true } },
    },
  })
  const points = base.balance + bonus.pointsEarned,
    qualifying = base.earned + bonus.pointsEarned
  const levels = milestones.filter(
    (m) => m.kind === 'nivel' && m.points <= qualifying,
  )
  return {
    points,
    legacyPoints: base.balance,
    bonusEarned: bonus.pointsEarned,
    cashbackCents: bonus.cashback,
    creditCents: bonus.credit,
    level: levels.at(-1) ?? null,
    milestones: milestones.map((m) => ({
      ...m,
      achieved: qualifying >= m.points,
    })),
    history: bonus.history,
    coupons: coupons.map((c) => ({
      code: c.codigo,
      value: c.valor,
      minimum: c.valorMinimo,
      type: c.tipoDesconto,
      expiresAt: c.fimEm,
      available:
        c.ativo &&
        (!c.fimEm || c.fimEm > now) &&
        (c.limiteUsos === null || c._count.usos < c.limiteUsos),
    })),
    gifts,
    referralCode: referral?.code ?? null,
    referrals: referrals.map(({ id, status, createdAt, verifiedAt }) => ({
      id,
      status,
      createdAt,
      verifiedAt,
    })),
  }
}
