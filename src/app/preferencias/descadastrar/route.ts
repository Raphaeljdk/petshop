import { NextRequest, NextResponse } from 'next/server'
import { assertSameOrigin } from '@/lib/auth-http'
import { db } from '@/lib/db'
import { readUnsubscribe } from '@/lib/marketing-campaigns'
function page(text: string, confirm: boolean, status = 200) {
  return new NextResponse(
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Preferências | Matilha Prado</title></head><body><main><h1>Mensagens da Matilha Prado</h1><p>' +
      text +
      '</p>' +
      (confirm
        ? '<form method="post"><button>Confirmar descadastro deste canal</button></form>'
        : '') +
      '</main></body></html>',
    {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex',
        'Content-Security-Policy':
          "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      },
    },
  )
}
const token = (req: NextRequest) => readUnsubscribe(req.nextUrl.searchParams.get('t') || '')
export function GET(req: NextRequest) {
  return token(req)
    ? page('Confirme para encerrar o recebimento de promoções neste canal.', true)
    : page('Este link é inválido. Consulte as preferências na sua conta.', false, 400)
}
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req)
  } catch {
    return page('Solicitação inválida.', false, 403)
  }
  const data = token(req)
  if (!data) return page('Link inválido.', false, 400)
  const flag = data.channel === 'email' ? 'marketingEmail' : 'marketingWhatsapp'
  await db.$transaction([
    db.portalClientPreferences.updateMany({
      where: { clienteId: data.id },
      data: { [flag]: false },
    }),
    db.portalMessageDelivery.updateMany({
      where: {
        clienteId: data.id,
        channel: data.channel,
        kind: { startsWith: 'marketing:' },
        status: 'pendente',
      },
      data: { status: 'cancelado' },
    }),
  ])
  return page('O recebimento de promoções por este canal foi desativado.', false)
}
