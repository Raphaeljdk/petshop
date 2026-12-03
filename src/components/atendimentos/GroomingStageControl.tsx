'use client'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { currentStage,groomingStages } from '@/lib/grooming-stages'
export function GroomingStageControl({id,events,reload}:{id:string;events:{acao:string}[];reload:()=>Promise<void>}){
  const [busy,setBusy]=useState(false),[choice,setChoice]=useState('')
  const options=groomingStages.slice(currentStage(events)+1)
  if(!options.length)return <p>Pronto para retirada</p>
  const selected=options.find(([k])=>k===choice)?.[0]||options[0][0]
  async function save(){setBusy(true)
    try{const r=await fetch('/api/processos/'+encodeURIComponent(id)+'/ficha/etapa',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({stage:selected})})
      if(!r.ok)throw Error((await r.json()).error||'Falha ao registrar etapa.')
      await reload();toast.success('Etapa registrada.')
    }catch(e){toast.error(e instanceof Error?e.message:'Falha ao registrar etapa.')}finally{setBusy(false)}
  }
  return <div className="flex flex-wrap items-end gap-2"><label className="grid gap-1 text-sm">Etapa visível ao tutor<select className="min-h-11 rounded-lg border bg-background px-3" value={selected} onChange={e=>setChoice(e.target.value)}>{options.map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label><Button variant="outline" disabled={busy} onClick={save}>Registrar etapa</Button></div>
}
