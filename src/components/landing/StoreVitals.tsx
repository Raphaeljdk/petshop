'use client'
import {useReportWebVitals} from 'next/web-vitals'
import {trackingChoices} from '@/lib/storefront-events'

const storePage=(path:string)=>path==='/'||path==='/loja'||path.startsWith('/loja/')
const seen=new Set<string>()
const report:Parameters<typeof useReportWebVitals>[0]=metric=>{
  if (!['LCP','CLS','INP'].includes(metric.name)||!trackingChoices().analytics) return
  const nav=performance.getEntriesByType('navigation')[0]
  if(!nav || !storePage(new URL(nav.name).pathname) || !storePage(location.pathname)) return
  const key=metric.name+metric.id
  if(seen.has(key))return
  seen.add(key)
  void fetch('/api/public/medicao/vitais',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({metric:metric.name,value:metric.value,consent:true})
  }).catch(()=>{})
}
export function StoreVitals(){useReportWebVitals(report);return null}
