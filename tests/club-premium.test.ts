import { afterAll, beforeAll, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import {
  grantAmount,
  merchandiseBasis,
  ruleInput,
} from '../src/lib/club-policy'
import {
  clubBalances,
  lockClub,
  pointAllocations,
  syncClub,
} from '../src/lib/club-ledger'
import { readWallet } from '../src/lib/club-wallet'
const db = new PrismaClient()
const prefix = 'qa-club-' + randomUUID(),
  buyer = prefix + '-a',
  other = prefix + '-b',
  rule = prefix + '-rule',
  sale = prefix + '-sale'
const day = 86400000,
  now = new Date('2026-10-10T12:00:00Z'),
  startsAt = new Date(+now - day)
const previousFlag = process.env.MATILHA_CLUB_APPROVED
const config = {
  title: 'Benefício exclusivo do teste',
  source: 'compra',
  asset: 'pontos',
  fixed: 12,
  rateBps: 0,
  minimumCents: 0,
  maximumGrant: null,
  minUseCents: 0,
  maxUseCents: null,
  category: null,
  productId: null,
  service: null,
  validDays: 1,
}
beforeAll(async () => {
  if (!/\/matilha_auth_test(?:\?|$)/.test(process.env.DATABASE_URL || ''))
    throw Error('O clube exige o PostgreSQL de teste.')
  await db.cliente.createMany({
    data: [buyer, other].map((id) => ({
      id,
      nome: 'Tutor de teste',
      telefone: '11900000000',
    })),
  })
  await db.clubRule.create({
    data: {
      ...config,
      id: rule,
      createdBy: prefix,
      startsAt,
      approvedBy: prefix,
    },
  })
  await db.venda.create({
    data: {
      id: sale,
      clienteId: buyer,
      total: 10.9,
      valorFrete: 1,
      createdAt: now,
      status: 'concluida',
    },
  })
})
afterAll(async () => {
  if (previousFlag === undefined) delete process.env.MATILHA_CLUB_APPROVED
  else process.env.MATILHA_CLUB_APPROVED = previousFlag
  await db.clubAllocation.deleteMany({ where: { entry: { ruleId: rule } } })
  await db.clubReversal.deleteMany({ where: { entry: { ruleId: rule } } })
  await db.clubEntry.deleteMany({ where: { ruleId: rule } })
  await db.loyaltyRedemption.deleteMany({ where: { clienteId: buyer } })
  await db.clubRule.deleteMany({ where: { id: rule } })
  await db.venda.deleteMany({ where: { id: sale } })
  await db.cliente.deleteMany({ where: { id: { in: [buyer, other] } } })
  await db.$disconnect()
})
test('percentual, centavos, desconto proporcional e teto respeitam a base comercial', () => {
  const items = [
    {
      produtoId: 'a',
      produto: { categoria: 'Petisco' },
      precoUnit: 20,
      quantidade: 1,
    },
    {
      produtoId: 'b',
      produto: { categoria: 'Banho' },
      precoUnit: 10,
      quantidade: 2,
    },
  ]
  expect(
    merchandiseBasis(35, 5, items, { productId: 'b', category: null }),
  ).toBe(1500)
  expect(
    merchandiseBasis(35, 5, items, {
      productId: 'inexistente',
      category: null,
    }),
  ).toBe(0)
  expect(
    grantAmount({ ...config, fixed: 0, rateBps: 500, maximumGrant: 70 }, 1500),
  ).toBe(70)
  expect(grantAmount({ ...config, minimumCents: 1600 }, 1500)).toBe(0)
  expect(
    ruleInput.safeParse({ ...config, rateBps: 100, asset: 'pontos' }).success,
  ).toBe(false)
})
test('regra desligada, acesso do titular, concorrência, validade e estorno conservam o extrato', async () => {
  const sync = () =>
    db.$transaction(async (tx) => {
      await lockClub(tx, buyer)
      await syncClub(tx, buyer, now)
    })
  delete process.env.MATILHA_CLUB_APPROVED
  await sync()
  expect(await db.clubEntry.count({ where: { ruleId: rule } })).toBe(0)
  process.env.MATILHA_CLUB_APPROVED = 'true'
  await Promise.all([sync(), sync(), sync()])
  const b = await clubBalances(db, buyer, now)
  expect(b.pointsEarned).toBe(12)
  expect(b.lots).toHaveLength(1)
  expect((await readWallet(db, other, now)).history).toHaveLength(0)
  const used = await db.loyaltyRedemption.create({
    data: { clienteId: buyer, points: 7, couponCode: prefix },
  })
  await db.clubAllocation.createMany({
    data: pointAllocations(b.lots, 7, used.id),
  })
  const expired = await clubBalances(db, buyer, new Date(+now + 2 * day))
  expect(expired.pointsEarned).toBe(7)
  expect(expired.history[0].spent).toBe(7)
  expect(expired.lots).toHaveLength(0)
  await db.venda.update({ where: { id: sale }, data: { status: 'cancelada' } })
  await Promise.all([sync(), sync()])
  const reversed = await clubBalances(db, buyer, now)
  expect(reversed.pointsEarned).toBe(0)
  expect(reversed.history[0].status).toBe('estornado')
  expect(
    await db.clubReversal.count({ where: { entry: { ruleId: rule } } }),
  ).toBe(1)
})
