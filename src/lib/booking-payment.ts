export type BookingPaymentMode = 'integral' | 'sinal'

export function bookingDeposit(totalCentavos: number, mode: BookingPaymentMode): number | null {
  return mode === 'sinal' ? Math.ceil(totalCentavos / 2) : null
}
