import { z } from 'zod'
import { diaAgendaSchema, diaSaoPaulo } from './agenda-servicos-dia'
export const reports = [
  'vendas',
  'produtos',
  'servicos',
  'clientes',
  'estoque',
  'equipe',
  'agendamentos',
  'planos',
  'fidelidade',
  'campanhas',
  'marketplaces',
  'conversoes',
  'auditoria',
  'carrossel',
] as const
export const triggers = [
  'banho',
  'inativos',
  'carrinho',
  'aniversario',
  'renovacao',
  'recompra',
  'lancamento',
  'oferta',
  'cupom',
  'sazonal',
  'avaliacao',
] as const
export const seasons = [
  'natal',
  'pascoa',
  'halloween',
  'ano-novo',
  'carnaval',
  'black-friday',
  'dia-dos-animais',
  'aniversario',
] as const
export const sections = ['categorias', 'marcas', 'banho', 'planos', 'campanha', 'blog'] as const
const text = z.string().trim().max(140),
  ids = z
    .array(text.min(1))
    .max(30)
    .refine((a) => a.length === new Set(a).size)
export const editor = z
  .object({
    title: text.min(2),
    headline: text,
    accent: text,
    badge: text,
    description: z.string().trim().max(320),
    theme: z.enum(seasons).nullable(),
    motion: z.enum(['normal', 'suave', 'estatico']),
    shelf: z.enum(['novidades', 'ofertas', 'catalogo']),
    featured: ids,
    categoryOrder: ids,
    hidden: z.array(z.enum(sections)).max(6),
    bannerProductId: text,
    mascotProducts: z
      .object({
        osso: text.optional(),
        frasco: text.optional(),
        corda: text.optional(),
        tigela: text.optional(),
        acessorios: text.optional(),
      })
      .strict(),
  })
  .strict()
export type Edition = z.infer<typeof editor> & { id: string }
export const automation = z
  .object({
    title: text.min(2),
    trigger: z.enum(triggers),
    channel: z.enum(['email', 'whatsapp']),
    message: z.string().trim().min(10).max(420),
    days: z.number().int().min(1).max(730),
    frequencyDays: z.number().int().min(1).max(365),
    targetId: text,
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
  })
  .strict()
  .refine((s) => new Date(s.startsAt) < new Date(s.endsAt), 'Confira o período da campanha.')
export const dateLabel = (v: Date | null) => (v ? diaSaoPaulo(v) : null)
export function reportFilter(q: URLSearchParams, now = new Date()) {
  const period = z
    .enum(['dia', 'semana', 'mes', 'ano', 'intervalo'])
    .parse(q.get('periodo') || 'mes')
  const today = diaSaoPaulo(now),
    d = new Date(today + 'T12:00:00Z')
  if (period === 'semana') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  if (period === 'mes') d.setUTCDate(1)
  if (period === 'ano') d.setUTCMonth(0, 1)
  const from =
      period === 'intervalo' ? diaAgendaSchema.parse(q.get('de')) : d.toISOString().slice(0, 10),
    to = period === 'intervalo' ? diaAgendaSchema.parse(q.get('ate')) : today
  const range = {
    gte: new Date(from + 'T00:00:00-03:00'),
    lt: new Date(+new Date(to + 'T00:00:00-03:00') + 86400000),
  }
  if (+range.lt <= +range.gte || +range.lt - +range.gte > 366 * 86400000)
    throw new RangeError('Escolha até 366 dias.')
  return {
    from,
    to,
    range,
    channel: text.parse(q.get('canal') || ''),
    category: text.parse(q.get('categoria') || ''),
    staff: text.parse(q.get('profissional') || ''),
    min: z.coerce
      .number()
      .int()
      .min(0)
      .max(100000)
      .parse(q.get('minimo') || 0),
  }
}
export type Filter = ReturnType<typeof reportFilter>
export type Report = { columns: string[]; rows: (string | number | null)[][] }
