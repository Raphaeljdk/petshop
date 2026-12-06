import webpush from 'web-push'
import { z } from 'zod'
import { db } from '@/lib/db'

export function allowedPushEndpoint(raw:string) {
  try {
    const url=new URL(raw), host=url.hostname
    if(url.protocol!=='https:' || url.username || url.password || url.port || url.hash)return false
    return host==='fcm.googleapis.com' || host==='web.push.apple.com' || host.endsWith('.push.apple.com') || host==='updates.push.services.mozilla.com' || host.endsWith('.push.services.mozilla.com') || host.endsWith('.notify.windows.com')
  } catch {return false}
}
export const pushSubscription=z.object({endpoint:z.string().max(2500).refine(allowedPushEndpoint),keys:z.object({auth:z.string().regex(/^[\w-]{22}={0,2}$/),p256dh:z.string().regex(/^[\w-]{87}=?$/)}).strict()}).strict()
export function pushConfig(){
  const publicKey=process.env.WEB_PUSH_VAPID_PUBLIC?.trim(),privateKey=process.env.WEB_PUSH_VAPID_PRIVATE?.trim(),subject=process.env.WEB_PUSH_CONTACT?.trim()
  return process.env.PORTAL_PUSH_ENABLED==='true' && publicKey && privateKey && subject && /^(mailto:|https:\/\/)/.test(subject)?{publicKey,privateKey,subject}:null
}
export async function sendPortalPush(clienteId:string,id:string){
  const vapidDetails=pushConfig()
  if(!vapidDetails)throw Error('Push indisponível')
  const rows=await db.portalPushSubscription.findMany({where:{clienteId}})
  let delivered=0
  for(const sub of rows){
    if(!allowedPushEndpoint(sub.endpoint))continue
    try {
      await webpush.sendNotification({endpoint:sub.endpoint,keys:{auth:sub.auth,p256dh:sub.p256dh}},JSON.stringify({id}),{vapidDetails,TTL:3600,timeout:8000})
      delivered++
    } catch(error){
      if([404,410].includes((error as {statusCode?: number}).statusCode||0))await db.portalPushSubscription.deleteMany({where:{id:sub.id,clienteId}})
    }
  }
  if(!delivered)throw Error('Nenhuma confirmação de entrega.')
  return 'push:'+id
}
