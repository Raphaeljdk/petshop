import { trackingChoices } from './storefront-events'
import { bannerIds, type Banner, type BannerAction, type BannerStep } from './carousel-policy'

const originKey = 'matilha:carrossel:origem'
const sessionKey = 'matilha:carrossel:sessao'
const pending = new Set<string>()

function allowed() {
  return process.env.NEXT_PUBLIC_MATILHA_METRICAS === 'true' && trackingChoices().analytics
}

export function clearCarouselAttribution() {
  try {
    sessionStorage.removeItem(originKey)
    sessionStorage.removeItem(sessionKey)
  } catch {}
  pending.clear()
}

function record(banner: Banner, step: BannerStep) {
  if (!allowed()) return
  try {
    const session = sessionStorage.getItem(sessionKey) || crypto.randomUUID()
    sessionStorage.setItem(sessionKey, session)
    const key = [session, new Date().toLocaleDateString('en-CA', {timeZone:'America/Sao_Paulo'}), banner, step].join(':')
    if (pending.has(key)) return
    pending.add(key)
    void fetch('/api/public/medicao', {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({event:'carrossel', session, consent:true, banner, step}),
    }).then(r => { if (!r.ok) pending.delete(key) }).catch(() => pending.delete(key))
  } catch {}
}

export function viewBanner(banner: Banner) { record(banner, 'vista') }

export function clickBanner(banner: Banner, action: BannerAction) {
  if (!allowed()) return
  record(banner, 'vista')
  record(banner, action)
  try { sessionStorage.setItem(originKey, JSON.stringify({banner, action, at:Date.now()})) } catch {}
}

export function completeBanner(event: 'purchase' | 'schedule') {
  if (!allowed()) return
  try {
    const origin = JSON.parse(sessionStorage.getItem(originKey) || 'null')
    if (!origin || !bannerIds.includes(origin.banner) || Date.now() - origin.at > 30 * 60000) return
    const matches = event === 'purchase' ? origin.action === 'loja' : ['agenda','servicos'].includes(origin.action)
    if (!matches) return
    record(origin.banner, event === 'purchase' ? 'compra' : 'reserva')
    sessionStorage.removeItem(originKey)
  } catch {}
}
