import { z } from 'zod'

export const sources = [
  'compra',
  'banho',
  'plano',
  'indicacao',
  'aniversario',
  'campanha',
  'administrador',
] as const
export const assets = ['pontos', 'cashback', 'credito'] as const
export const milestones = [
  'nivel',
  'conquista',
  'medalha',
  'missao',
  'meta',
] as const
const cents = z.number().int().min(0).max(10_000_000)
const optionalName = z.string().trim().min(1).max(100).nullable().default(null)
const label = z.string().trim().min(3).max(120)
export const ruleInput = z
  .object({
    title: label,
    source: z.enum(sources),
    asset: z.enum(assets),
    fixed: cents,
    rateBps: z.number().int().min(0).max(10_000),
    minimumCents: cents,
    maximumGrant: cents.positive().nullable(),
    minUseCents: cents,
    maxUseCents: cents.positive().nullable(),
    category: optionalName,
    productId: optionalName,
    service: optionalName,
    validDays: z.number().int().min(1).max(3650).nullable(),
  })
  .strict()
  .superRefine((r, ctx) => {
    function invalid(message: string) {
      ctx.addIssue({ code: 'custom', message })
    }
    if (!r.fixed && !r.rateBps) invalid('Informe o valor do benefício.')
    if (
      r.rateBps &&
      (r.asset !== 'cashback' ||
        !['compra', 'banho', 'plano'].includes(r.source))
    )
      invalid('O percentual exige cashback sobre um valor pago.')
    if ((r.productId || r.category) && r.source !== 'compra')
      invalid('O filtro de catálogo exige uma compra.')
    if (r.service && r.source !== 'banho')
      invalid('O filtro de serviço exige um atendimento.')
    if (r.maxUseCents !== null && r.minUseCents > r.maxUseCents)
      invalid('Confira os limites de uso.')
  })
export const milestoneInput = z
  .object({
    kind: z.enum(milestones),
    title: label,
    description: z.string().trim().min(3).max(750),
    points: cents,
  })
  .strict()
export function grantAmount(
  rule: {
    fixed: number
    rateBps: number
    minimumCents: number
    maximumGrant: number | null
  },
  basis: number,
) {
  if (!Number.isSafeInteger(basis) || basis < rule.minimumCents || basis < 0)
    return 0
  return Math.min(
    rule.maximumGrant ?? 2_147_483_647,
    rule.fixed + Number((BigInt(basis) * BigInt(rule.rateBps)) / BigInt(10000)),
  )
}
export function merchandiseBasis(
  total: number,
  freight: number | null,
  items: {
    precoUnit: number
    quantidade: number
    produtoId: string
    produto: { categoria: string }
  }[],
  filter: { category: string | null; productId: string | null },
) {
  const net = Math.max(0, Math.round((total - (freight || 0)) * 100))
  if (!filter.category && !filter.productId) return net
  let all = 0,
    selected = 0
  for (const i of items) {
    const gross = Math.round(i.precoUnit * 100) * i.quantidade
    all += gross
    if (
      (!filter.category || i.produto.categoria === filter.category) &&
      (!filter.productId || i.produtoId === filter.productId)
    )
      selected += gross
  }
  return selected > 0 && all > 0
    ? Math.min(selected, Math.floor((net * selected) / all))
    : 0
}
export function clubApproved() {
  return process.env.MATILHA_CLUB_APPROVED === 'true'
}
