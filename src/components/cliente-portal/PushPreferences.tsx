'use client'
import { useEffect,useState } from 'react'
import { Button } from '@/components/ui/button'
import { portalRequest } from './ExperienceProvider'
export function PushPreferences(){
  const [key,setKey]=useState(''),[active,setActive]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
  useEffect(()=>{
    if(!('serviceWorker' in navigator)||!('Notification' in window)||!('PushManager' in window))return
    let live=true
    void Promise.all([portalRequest<{publicKey:string|null}>('/api/cliente/push'),navigator.serviceWorker.ready]).then(async([c,sw])=>{
      const s=await sw.pushManager.getSubscription()
      if(live){setKey(c.publicKey||'');setActive(Boolean(s))}
    }).catch(()=>{})
    return ()=>{live=false}
  },[])
  if(!key)return null
  async function toggle(){
    setBusy(true);setMessage('')
    try{
      const manager=(await navigator.serviceWorker.ready).pushManager
      let s=await manager.getSubscription()
      if(active && s){
        await portalRequest('/api/cliente/push',{method:'DELETE',body:JSON.stringify({endpoint:s.endpoint})})
        await s.unsubscribe();setActive(false)
      }else{
        if(await Notification.requestPermission()!=='granted'){setMessage('Permita notificações nas configurações do navegador.');return}
        const applicationServerKey=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
        s??=await manager.subscribe({userVisibleOnly:true,applicationServerKey})
        const {endpoint,keys}=s.toJSON()
        try{await portalRequest('/api/cliente/push',{method:'PUT',body:JSON.stringify({endpoint,keys})})}
        catch(e){await s.unsubscribe();throw e}
        setActive(true)
      }
    }catch{setMessage('Não foi possível atualizar as notificações neste dispositivo.')}finally{setBusy(false)}
  }
  return <div><Button variant="outline" disabled={busy} onClick={toggle}>{active?'Desativar':'Ativar'} notificações neste dispositivo</Button><p role="status">{message}</p></div>
}
