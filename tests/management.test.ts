import { afterAll, beforeAll, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { unzipSync, strFromU8 } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { db } from '../src/lib/db'
import { reportFilter, editor } from '../src/lib/management-policy'
import { managementSummary, managementReport } from '../src/lib/management-data'
import { writeExcel, writePdf } from '../src/lib/management-export'
import {
  readUnsubscribe,
  unsubscribeToken,
  enqueueMarketing,
  marketingDeliveryAllowed,
} from '../src/lib/marketing-campaigns'
import { editionView } from '../src/lib/management-editorial'
const key = 'qa-mgmt-' + randomUUID(),
  other = key + '-b',
  now = new Date('2026-09-15T12:00:00Z')
const before = {
  flag: process.env.MATILHA_MARKETING_APPROVED,
  origin: process.env.MATILHA_PUBLIC_ORIGIN,
  key: process.env.MATILHA_MARKETING_SIGNING_KEY,
}
const fixture = {
  title: key,
  badge: '',
  headline: '',
  accent: '',
  description: '',
  theme: 'natal',
  shelf: 'ofertas',
  motion: 'suave',
  featured: [],
  categoryOrder: [],
  hidden: [],
  bannerProductId: '',
  mascotProducts: {},
}
beforeAll(async () => {
  if (!/\/matilha_auth_test(?:\?|$)/.test(process.env.DATABASE_URL || ''))
    throw Error('Use o PostgreSQL de teste')
  await db.cliente.createMany({
    data: [key, other].map((id) => ({ id, nome: 'Teste gestão', telefone: '11900000000' })),
  })
  await db.venda.createMany({
    data: [
      { id: key, total: 20, status: 'concluida' },
      { id: other, total: 80, status: 'cancelada' },
    ].map((a) => ({ ...a, clienteId: key, createdAt: now, canal: key })),
  })
  await db.managementEdition.create({
    data: { id: key, title: key, content: fixture, author: key },
  })
  await db.portalClientPreferences.createMany({
    data: [
      { clienteId: key, marketingEmail: true },
      { clienteId: other, marketingEmail: false },
    ],
  })
  await db.managementCampaign.create({
    data: {
      id: key,
      title: key,
      trigger: 'sazonal',
      channel: 'email',
      message: 'Benefício de teste isolado',
      days: 3,
      frequencyDays: 4,
      startsAt: new Date(+now - 86400000),
      endsAt: new Date(+now + 86400000),
      active: true,
      author: key,
    },
  })
})
afterAll(async () => {
  for (const [k, v] of Object.entries({
    MATILHA_MARKETING_APPROVED: before.flag,
    MATILHA_PUBLIC_ORIGIN: before.origin,
    MATILHA_MARKETING_SIGNING_KEY: before.key,
  })) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
  if (!/\/matilha_auth_test(?:\?|$)/.test(process.env.DATABASE_URL || '')) return
  await db.$transaction([
    db.portalMessageDelivery.deleteMany({ where: { kind: 'marketing:' + key } }),
    db.managementCampaign.deleteMany({ where: { id: key } }),
    db.managementEdition.deleteMany({ where: { id: key } }),
    db.portalClientPreferences.deleteMany({ where: { clienteId: { in: [key, other] } } }),
    db.venda.deleteMany({ where: { canal: key } }),
    db.cliente.deleteMany({ where: { id: { in: [key, other] } } }),
  ])
})
test('vendas liquidadas e ticket em centavos no fuso da loja', async () => {
  const f = reportFilter(new URLSearchParams({ periodo: 'dia', canal: key }), now)
  expect(f.range.gte.toISOString()).toBe('2026-09-15T03:00:00.000Z')
  const r = await managementSummary(f)
  expect([r.orders, r.cents, r.ticket]).toEqual([1, 2000, 2000])
  expect((await managementReport('vendas', f)).rows[0]).toEqual([key, '2026-09-15', key, 20])
  expect(() =>
    reportFilter(new URLSearchParams('periodo=intervalo&de=2020-01-01&ate=2026-12-01')),
  ).toThrow()
})
test('Excel numérico e texto literal, PDF legível por leitor independente', async () => {
  const value = { columns: ['Nome', 'Valor'], rows: [['=3+5 & <a>', 25]] }
  const xml = strFromU8(unzipSync(writeExcel(value))['xl/worksheets/sheet1.xml'])
  expect(xml).toContain('=3+5 &amp; &lt;a&gt;')
  expect(xml).toContain('<v>25</v>')
  expect(xml).not.toContain('<f>')
  expect((await PDFDocument.load(await writePdf(value, 'Teste'))).getPageCount()).toBe(1)
})
test('somente edições vigentes entram na vitrine', async () => {
  expect((await editionView(key))?.id).toBe(key)
  expect((await editionView(undefined, now))?.id).not.toBe(key)
  expect(editor.safeParse({ ...fixture, featured: ['x', 'x'] }).success).toBe(false)
  await db.managementEdition.update({
    where: { id: key },
    data: { startsAt: now, endsAt: new Date(+now + 1000), publishedAt: now },
  })
  expect((await editionView(undefined, now))?.id).toBe(key)
  expect((await editionView(undefined, new Date(+now + 2000)))?.id).not.toBe(key)
})
test('consentimento por canal, opt-out assinado e fila idempotente sob concorrência', async () => {
  process.env.MATILHA_MARKETING_SIGNING_KEY = randomUUID()
  process.env.MATILHA_PUBLIC_ORIGIN = 'https://matilha.example.test'
  delete process.env.MATILHA_MARKETING_APPROVED
  expect(await enqueueMarketing(now)).toBe(0)
  const token = unsubscribeToken(key, 'email')!
  expect(readUnsubscribe(token)).toEqual({ id: key, channel: 'email' })
  expect(readUnsubscribe(token + '.')).toBeNull()
  process.env.MATILHA_MARKETING_APPROVED = 'true'
  await Promise.all([enqueueMarketing(now), enqueueMarketing(now)])
  expect(
    await db.portalMessageDelivery.count({ where: { kind: 'marketing:' + key, clienteId: key } }),
  ).toBe(1)
  expect(
    await db.portalMessageDelivery.count({ where: { kind: 'marketing:' + key, clienteId: other } }),
  ).toBe(0)
  await db.portalClientPreferences.update({
    where: { clienteId: key },
    data: { marketingEmail: false },
  })
  expect(await marketingDeliveryAllowed('marketing:' + key, key, 'email', now)).toBe(false)
})
