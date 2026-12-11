'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { AdminAlert, AdminAlertTab } from '@/lib/admin-requests'

export function useAdminAlerts(enabled: boolean, onOpen: (tab:AdminAlertTab, id?:string|null)=>void) {
  const [alerts,setAlerts] = useState<AdminAlert[]>([])
  const [error,setError] = useState(false)
  const previous = useRef<AdminAlert[]|null>(null)
  const open = useRef(onOpen)
  const refreshRef = useRef<()=>void>(()=>{})
  useEffect(()=>{open.current=onOpen},[onOpen])
  const refresh = useCallback(()=>refreshRef.current(),[])
  useEffect(()=>{
    if(!enabled){previous.current=null;setAlerts([]);setError(false);return}
    let live=true
    let busy=false
    const seen=new Set<string>()
    const load=async()=>{
      if(!live||busy)return
      busy=true
      try{
        const res=await fetch('/api/admin/alertas',{credentials:'same-origin',cache:'no-store'})
        if(!res.ok)throw new Error('Falha ao atualizar alertas')
        const data=await res.json() as {alerts:AdminAlert[]}
        if(!live)return
        for(const current of data.alerts){
          if(!current.count||!current.newestId)continue
          const before=previous.current?.find(item=>item.tab===current.tab)
          const key=current.tab+':'+current.newestId
          if(!seen.has(key)&&(!before||current.count>before.count||(current.count===before.count&&current.newestId!==before.newestId))){
            toast.info(current.title,{
              id:'admin-alert-'+current.tab,
              description:`${current.count} ${current.count===1?'item aguardando':'itens aguardando'} atenção da equipe.`,
              duration:12000,
              action:{label:'Abrir',onClick:()=>open.current(current.tab,current.newestId)},
            })
          }
          seen.add(key)
        }
        previous.current=data.alerts
        setAlerts(data.alerts);setError(false)
      }catch{if(live)setError(true)}finally{busy=false}
    }
    refreshRef.current=()=>{void load()}
    void load()
    const timer=window.setInterval(load,15000)
    window.addEventListener('focus',load)
    return ()=>{live=false;clearInterval(timer);window.removeEventListener('focus',load);refreshRef.current=()=>{}}
  },[enabled])
  return {alerts,error,refresh}
}
