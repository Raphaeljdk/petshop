'use client'
import { useEffect } from 'react'
import { trackingChoices } from '@/lib/storefront-events'
import { clearCarouselAttribution, completeBanner } from '@/lib/carousel-measurement'
import { StoreVitals } from './StoreVitals'
export function StoreMeasurement() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_MATILHA_METRICAS !== 'true') return
    const sessionKey = 'matilha:medicao:sessao',
      seen = new Set<string>()
    function emit(event: string) {
      try {
        if (!trackingChoices().analytics) {
          clearCarouselAttribution()
          sessionStorage.removeItem(sessionKey)
          seen.clear()
          return
        }
        let session = sessionStorage.getItem(sessionKey)
        if (!session) {
          if (
            !['/', '/loja'].includes(location.pathname) &&
            !location.pathname.startsWith('/loja/')
          )
            return
          session = crypto.randomUUID()
          sessionStorage.setItem(sessionKey, session)
        }
        const key =
          new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) + event
        if (seen.has(key)) return
        seen.add(key)
        const campaign = new URLSearchParams(location.search).get('campanha')
        void fetch('/api/public/medicao', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            session,
            event,
            consent: true,
            campaign: campaign && /^[\w-]{1,100}$/.test(campaign) ? campaign : null,
          }),
          keepalive: true,
        })
          .then((r) => {
            if (!r.ok) seen.delete(key)
          })
          .catch(() => seen.delete(key))
      } catch {}
    }
    const consent = () => emit('visita')
    const event = (e: Event) => {
      const n = (e as CustomEvent).detail?.name
      if (n === 'purchase' || n === 'schedule') { completeBanner(n); emit(n) }
    }
    consent()
    window.addEventListener('matilha:preferencias-medicao', consent)
    window.addEventListener('matilha:store-event', event)
    return () => {
      window.removeEventListener('matilha:store-event', event)
      window.removeEventListener('matilha:preferencias-medicao', consent)
    }
  }, [])
  return <StoreVitals/>
}
