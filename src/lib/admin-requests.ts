import type { Prisma } from '@prisma/client'

export const gravataWhere: Prisma.BookingRequestWhereInput = {
  gravataPrecoCentavos: { gt: 0 },
  OR: [{ gravataNome: { not: null } }, { gravataFoto: { not: null } }],
}
export const gravataAtivaWhere: Prisma.BookingRequestWhereInput = {
  ...gravataWhere,
  status: { in: ['solicitado', 'confirmado'] },
  gravataConcluidaEm: null,
}

export type AdminAlertTab = 'gravatas' | 'solicitacoes' | 'blog' | 'servicos-portal'
export type AdminAlert = {
  tab: AdminAlertTab
  title: string
  count: number
  newestId: string | null
}

type Payment = {
  status: string; mercadoPagoStatus: string | null; mercadoPagoId: string | null;
  clienteId: string | null; total: number
}
export function gravataPaymentLabel(booking: {
  status: string; clienteId: string; sinalCentavos: number | null; servicoPrecoCentavos: number | null;
  gravataPrecoCentavos: number; pagamentoVenda: Payment | null
}): string {
  if (['cancelado', 'recusado'].includes(booking.status)) return 'Agendamento cancelado / recusado'
  const payment = booking.pagamentoVenda
  const total = (booking.servicoPrecoCentavos ?? 0) + booking.gravataPrecoCentavos
  if (payment?.status === 'concluida' && payment.mercadoPagoStatus === 'approved' &&
      payment.mercadoPagoId && !/^SIM[-_]/i.test(payment.mercadoPagoId) &&
      payment.clienteId === booking.clienteId && (booking.servicoPrecoCentavos ?? 0) > 0 && total > 0) {
    if (Math.round(payment.total * 100) === total) return 'Pagamento integral confirmado'
    if (booking.sinalCentavos && Math.round(payment.total * 100) === booking.sinalCentavos) return 'Sinal confirmado · saldo na comanda'
  }
  return 'Pagamento ainda não confirmado'
}
