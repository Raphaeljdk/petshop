import { NextRequest } from 'next/server'
import { z } from 'zod'
import { getUsuarioLogado } from '@/lib/auth-helpers'
import { experienceBody, experienceError } from '@/lib/customer-experience'
import { limitAuthAttempts } from '@/lib/auth-http'
import { privateJson } from '@/lib/management-access'
import { topicFor, productQuery, ceiling } from '@/lib/assistant-policy'
import { matilhaWhatsAppUrl, MATILHA_CONTACT } from '@/lib/matilha-contact'
import {
  available,
  money,
  price,
  makeSearchIndex,
  searchCatalog,
  type ShopProduct,
} from '@/lib/storefront-catalog'
import { GET as products } from '@/app/api/public/produtos/route'
import { GET as storefront } from '@/app/api/public/vitrine/route'
import type { ShopInfo } from '@/lib/storefront-content'
import { managementAnswer } from '@/lib/assistant-management'
import { classifyPublic } from '@/lib/assistant-provider'
import { personalize } from '@/lib/assistant-recommendations'
import { db } from '@/lib/db'
const schema = z
  .object({
    message: z.string().trim().min(1).max(450),
    petId: z.string().min(1).max(100).optional(),
  })
  .strict()
const human = { label: 'Conversar com a equipe', href: matilhaWhatsAppUrl() }
export async function POST(req: NextRequest) {
  try {
    if (process.env.MATILHA_HUSKY_DISABLED === 'true')
      return privateJson({
        text: 'A equipe pode ajudar pelo WhatsApp.',
        links: [human],
      })
    const { message, petId } = schema.parse(await experienceBody(req, 2400))
    const user = await getUsuarioLogado()
    const limited = await limitAuthAttempts(
      'assistente',
      user?.id ||
        req.headers.get('x-vercel-forwarded-for')?.split(',')[0] ||
        'visitante',
      30,
      5,
    )
    if (limited) return limited
    const reply = (
      text: string,
      links: { label: string; href: string }[] = [],
    ) => privateJson({ text, links })
    const topic = await classifyPublic(message, topicFor(message))
    switch (topic) {
      case 'saude':
        return reply(
          'Para avaliar sintomas ou indicar medicamentos, procure um médico-veterinário. Posso ajudar com os serviços de higiene da loja.',
          [human],
        )
      case 'endereco':
        return reply('Estamos na Av. Água Fria, 1647, em Santana, São Paulo.', [
          { label: 'Abrir mapa', href: MATILHA_CONTACT.google },
        ])
      case 'horarios':
        return reply(
          'O horário de atendimento divulgado pela loja é das 09h às 20h. A disponibilidade de banho depende da escala.',
          [human],
        )
      case 'equipe':
        return reply(
          'Você pode continuar a conversa com a equipe da Matilha.',
          [human],
        )
      case 'remarcar':
        return user?.role === 'CLIENTE' && user.cliente
          ? reply('Escolha seu atendimento e confira o novo horário antes de confirmar.', [{label:'Remarcar atendimento',href:'remarcar'}, human])
          : reply('Entre na sua conta para remarcar seu atendimento.', [{label:'Entrar na minha conta',href:'conta'}])
      case 'agendar':
        return reply(
          'Na agenda, escolha o pet e consulte os serviços, valores e horários disponíveis. Confira a reserva antes de confirmar.',
          [{ label: 'Abrir minha agenda', href: 'agenda' }, human],
        )
      case 'pedidos': {
        if (!user?.cliente || user.role !== 'CLIENTE')
          return reply('Entre com sua conta para consultar os seus pedidos.', [
            { label: 'Minha conta', href: 'conta' },
          ])
        const rows = await db.venda.findMany({
          where: { clienteId: user.cliente.id },
          orderBy: { createdAt: 'desc' },
          take: 3,
          select: {
            status: true,
            statusEntrega: true,
            total: true,
            createdAt: true,
          },
        })
        return reply(
          rows.length
            ? rows
                .map(
                  (r) =>
                    r.createdAt.toLocaleDateString('pt-BR', {
                      timeZone: 'America/Sao_Paulo',
                    }) +
                    ' · ' +
                    money(r.total) +
                    ' · ' +
                    r.status +
                    ' · entrega ' +
                    (r.statusEntrega || 'sob consulta'),
                )
                .join('\n')
            : 'Sua conta ainda não tem pedidos.',
        )
      }
      case 'gestao': {
        if (user?.role !== 'ADMIN')
          return reply('Essa consulta é exclusiva da gestão.')
        return reply(await managementAnswer(message))
      }
      case 'planos':
      case 'servicos': {
        const info: ShopInfo = await (await storefront()).json()
        if (topic === 'planos')
          return reply(
            info.plans?.length
              ? info.plans
                  .map(
                    (p) =>
                      p.title +
                      ' · ' +
                      p.sessions +
                      ' sessões · ' +
                      money(p.priceCents / 100),
                  )
                  .join('\n')
              : 'No momento não há planos com contratação confirmada na vitrine.',
            [human],
          )
        return reply(
          Object.entries(info.services || {})
            .map(
              ([k, v]) =>
                k +
                ' · ' +
                money(v.min) +
                (v.max > v.min ? ' a ' + money(v.max) : ''),
            )
            .join('\n') ||
            'Consulte o serviço para a raça e a pelagem do seu pet na agenda.',
          [{ label: 'Consultar agenda', href: 'agenda' }, human],
        )
      }
      case 'produtos': {
        const response = await products()
        if (!response.ok)
          return reply('O catálogo está indisponível agora.', [human])
        const rows: ShopProduct[] = await response.json(),
          limit = ceiling(message),
          q = productQuery(message)
        const stock = rows.filter(
          (p) => available(p) && (limit === null || price(p) <= limit),
        )
        const matches = q
          ? searchCatalog(makeSearchIndex(stock), q, 'relevancia')
          : stock
        let ranked = matches
        if (petId) {
          if (!user?.cliente || user.role !== 'CLIENTE')
            return reply('Entre com sua conta para escolher um pet.')
          const personal = await personalize(matches, user.cliente.id, petId)
          if (!personal)
            return reply('Este pet não está disponível na sua conta.')
          ranked = personal
        }
        const list = ranked.slice(0, 4)
        return reply(
          list.length
            ? 'Encontrei estas opções disponíveis na loja.'
            : 'Não encontrei produtos disponíveis com esses critérios. Tente o nome da marca ou da categoria.',
          list.map((p) => ({
            label: p.nome + ' · ' + money(price(p)),
            href: '/loja/produto/' + encodeURIComponent(p.id),
          })),
        )
      }
      default:
        return reply(
          'Oi! Sou o Husky da Matilha. Posso consultar a loja, seus pedidos ou a agenda.',
        )
    }
  } catch (error) {
    return experienceError(error)
  }
}
