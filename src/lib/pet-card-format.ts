import qrcode from 'qrcode-generator'
import { storeOrigin } from '@/lib/storefront-seo'

export const cardPath = (key: string) => '/carteirinha/' + encodeURIComponent(key)
export function cardQr(key: string) {
  const preview = process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
  const origin = preview && /^[a-z0-9-]+\.vercel\.app$/i.test(preview) ? 'https://' + preview : storeOrigin
  const qr = qrcode(0, 'M')
  qr.addData(origin + cardPath(key)); qr.make()
  return qr
}
export function cardDate(value?: string | Date | null) {
  if (!value) return ''
  const d = new Date(value)
  return Number.isFinite(d.valueOf()) ? d.toLocaleDateString('pt-BR', { timeZone:'UTC' }) : ''
}
