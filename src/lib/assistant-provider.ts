import { db } from './db'
import { topics, type Topic } from './assistant-policy'
import { normalize } from './storefront-catalog'
const providers = {
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openai: 'https://api.openai.com/v1/chat/completions',
} as const
const vocabulary = new Set(
  'loja produto produtos brinquedo compras presente coleira higiene petisco alimentar servico servicos banho tosa spa plano assinatura mensal agendamento reserva atendimento equipe onde fica abre fecha horario entrega pedido localizacao endereco duvida'.split(
    ' ',
  ),
)
export async function classifyPublic(message: string, fallback: Topic): Promise<Topic> {
  const provider = process.env.MATILHA_AI_PROVIDER
  if (
    process.env.MATILHA_AI_APPROVED !== 'true' ||
    (provider !== 'groq' && provider !== 'openai') ||
    fallback !== 'produtos'
  )
    return fallback
  const key = process.env.MATILHA_AI_KEY,
    model = process.env.MATILHA_AI_MODEL
  const max = Number(process.env.MATILHA_AI_MONTHLY_REQUESTS),
    limit = Number(process.env.MATILHA_AI_BUDGET_CENTS),
    price = Number(process.env.MATILHA_AI_MAX_CENTS_PER_REQUEST)
  if (
    !key ||
    !model ||
    ![max, limit, price].every((n) => Number.isSafeInteger(n) && n > 0) ||
    price > limit
  )
    return fallback
  const words = normalize(message)
    .split(' ')
    .filter((w) => vocabulary.has(w))
    .slice(0, 16)
    .join(' ')
  if (!words) return fallback
  const month = new Date().toISOString().slice(0, 7)
  try {
    const reserved = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'husky:' + month}))`
      const used = await tx.assistantUsage.upsert({
        where: { month },
        create: { month },
        update: {},
      })
      if (used.requests >= max || used.reservedCents + price > limit) return false
      await tx.assistantUsage.update({
        where: { month },
        data: { requests: { increment: 1 }, reservedCents: { increment: price } },
      })
      return true
    })
    if (!reserved) return fallback
    const r = await fetch(providers[provider], {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(4500),
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 8,
        messages: [
          {
            role: 'system',
            content:
              'Classifique a intenção em uma palavra: produtos, servicos, planos, agendar, endereco, horarios ou equipe.',
          },
          { role: 'user', content: words },
        ],
      }),
    })
    if (!r.ok) return fallback
    const result = await r.json(),
      n = result?.usage?.total_tokens
    if (Number.isSafeInteger(n) && n > 0 && n < 10000)
      await db.assistantUsage.update({ where: { month }, data: { tokens: { increment: n } } })
    const t = result.choices?.[0]?.message?.content?.trim()
    return topics.includes(t) &&
      ['produtos', 'servicos', 'planos', 'agendar', 'endereco', 'horarios', 'equipe'].includes(t)
      ? t
      : fallback
  } catch {
    return fallback
  }
}
