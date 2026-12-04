import { createHmac } from 'node:crypto'
import { z } from 'zod'
import { db } from './db'
import { topicFor } from './assistant-policy'
import { MATILHA_CONTACT } from './matilha-contact'
const inbound = z.object({
  object: z.literal('whatsapp_business_account'),
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          field: z.string(),
          value: z.object({
            metadata: z.object({ phone_number_id: z.string() }),
            messages: z
              .array(
                z.object({
                  id: z.string().max(512),
                  from: z.string().regex(/^\d{8,15}$/),
                  timestamp: z.string().regex(/^\d{1,12}$/),
                  type: z.string(),
                  text: z.object({ body: z.string().max(4096) }).optional(),
                }),
              )
              .optional(),
          }),
        }),
      ),
    }),
  ),
})
export async function handleAssistantWhatsApp(payload: unknown) {
  const phone = process.env.META_WHATSAPP_PHONE_NUMBER_ID,
    secret = process.env.META_WHATSAPP_APP_SECRET,
    token = process.env.META_WHATSAPP_ACCESS_TOKEN,
    version = process.env.META_WHATSAPP_GRAPH_VERSION,
    max = Number(process.env.MATILHA_HUSKY_WHATSAPP_MONTHLY_LIMIT)
  if (
    process.env.MATILHA_HUSKY_WHATSAPP_APPROVED !== 'true' ||
    process.env.MATILHA_HUSKY_DISABLED === 'true' ||
    !phone ||
    !secret ||
    !token ||
    !/^v\d+\.\d+$/.test(version || '') ||
    !Number.isInteger(max) ||
    max < 1
  )
    return
  const data = inbound.safeParse(payload)
  if (!data.success) return
  const digest = (v: string) => createHmac('sha256', secret).update(v).digest('hex')
  for (const entry of data.data.entry)
    for (const change of entry.changes) {
      if (change.field !== 'messages' || change.value.metadata.phone_number_id !== phone) continue
      for (const m of change.value.messages || []) {
        if (
          m.type !== 'text' ||
          !m.text ||
          Math.abs(Date.now() - Number(m.timestamp) * 1000) > 12 * 3600000
        )
          continue
        const text = m.text.body.trim(),
          command = text.toLocaleUpperCase('pt-BR'),
          contact = digest('contato:' + m.from),
          event = digest('mensagem:' + m.id),
          month = new Date().toISOString().slice(0, 7)
        const answer = await db.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'husky-whatsapp:' + month}))`
          if (await tx.assistantInbound.findUnique({ where: { event } })) return null
          const consent = await tx.assistantOptIn.findUnique({ where: { contact } })
          if (!consent && !['ATIVAR HUSKY'].includes(command)) return null
          await tx.assistantInbound.create({ data: { event, month, topic: topicFor(text) } })
          if (command === 'SAIR' || command === 'HUMANO') {
            await tx.assistantOptIn.deleteMany({ where: { contact } })
            return null
          }
          if (!consent) await tx.assistantOptIn.create({ data: { contact } })
          if ((await tx.assistantInbound.count({ where: { month } })) > max) return null
          if (command === 'ATIVAR HUSKY')
            return 'Husky ativado. Pergunte sobre horários e localização. Para falar com a equipe envie HUMANO. Para encerrar envie SAIR.'
          switch (topicFor(text)) {
            case 'horarios':
              return 'A loja divulga atendimento das 09h às 20h. Para consultar vagas, abra sua conta na loja.'
            case 'endereco':
              return 'Av. Água Fria, 1647, Santana, São Paulo. ' + MATILHA_CONTACT.google
            case 'saude':
              return 'Procure orientação de um médico-veterinário para questões de saúde.'
            default:
              return 'Para consultar itens disponíveis, sua agenda e seus pedidos, acesse a loja. Para falar com a equipe, envie HUMANO.'
          }
        })
        if (answer) {
          const res = await fetch(
            'https://graph.facebook.com/' + version + '/' + phone + '/messages',
            {
              method: 'POST',
              redirect: 'error',
              headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: m.from,
                type: 'text',
                text: { body: answer },
              }),
              signal: AbortSignal.timeout(5000),
            },
          )
          await db.assistantInbound.update({
            where: { event },
            data: { status: res.ok ? 'enviado' : 'verificar' },
          })
        }
      }
    }
}
