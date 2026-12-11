'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, Check, Gift, ImageIcon, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { portalRequest } from '@/components/cliente-portal/ExperienceProvider'

type Gravata = {
  id: string; petName: string; service: string; status: string; cliente: {nome:string;telefone:string};
  desiredAt: string; createdAt: string; gravataNome: string | null; gravataIdeia: string | null;
  gravataFoto?: string | null; gravataPrecoCentavos: number; gravataWhatsStatus: string;
  gravataVistaEm: string | null; gravataConcluidaEm: string | null; pagamento: string
}
const date = (value: string) => new Date(value).toLocaleString('pt-BR', {timeZone:'America/Sao_Paulo', dateStyle:'short', timeStyle:'short'})
const money = (cents: number) => (cents/100).toLocaleString('pt-BR', {style:'currency',currency:'BRL'})
const active = (item: Gravata) => ['solicitado','confirmado'].includes(item.status)
const whatsappLabel: Record<string,string> = {
  aguardando_pagamento:'Aguardando pagamento / envio', pendente:'Pendente', enviado:'Enviado',
  entregue:'Entregue', lido:'Lido', falhou:'Falhou', enviando:'Enviando', conferir_envio:'Envio a conferir',
}

export function GravatasView({ initialId, onUpdated }: { initialId?: string | null; onUpdated: () => void }) {
  const [filter, setFilter] = useState<'pendentes'|'historico'>('pendentes')
  const [page,setPage] = useState(1)
  const [total,setTotal] = useState(0)
  const [items,setItems] = useState<Gravata[]>([])
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [selected,setSelected] = useState<Gravata|null>(null)
  const [detailLoading,setDetailLoading] = useState(false)
  const [busy,setBusy] = useState(false)
  const detailSequence = useRef(0)
  const loadSequence = useRef(0)
  const load = useCallback(async () => {
    const seq = ++loadSequence.current
    setLoading(true)
    try {
      const data = await portalRequest<{items:Gravata[];total:number}>(`/api/admin/gravatas?filter=${filter}&page=${page}`)
      if(seq !== loadSequence.current) return
      if(page > 1 && !data.items.length) {setPage(p=>p-1); return}
      setItems(data.items);setTotal(data.total);setError('')
    } catch(err){if(seq===loadSequence.current)setError((err as Error).message)}
    finally {if(seq===loadSequence.current)setLoading(false)}
  },[filter,page])
  useEffect(()=>{void load();return ()=>{loadSequence.current++}},[load])
  const patch = async (id:string, action:'visualizar'|'concluir'|'reabrir') => {
    await portalRequest('/api/admin/gravatas',{method:'PATCH',body:JSON.stringify({id,action})})
    onUpdated()
  }
  async function openItem(id: string) {
    const seq = ++detailSequence.current
    setDetailLoading(true)
    setSelected(null)
    try {
      const {item} = await portalRequest<{item:Gravata}>(`/api/admin/gravatas?id=${encodeURIComponent(id)}`)
      if(seq!==detailSequence.current)return
      setSelected(item)
      if(!item.gravataVistaEm) {
        await patch(id,'visualizar')
        if(seq===detailSequence.current)setSelected(current=>current?.id===id?{...current,gravataVistaEm:new Date().toISOString()}:current)
        void load()
      }
    } catch(err){if(seq===detailSequence.current)toast.error((err as Error).message)}
    finally{if(seq===detailSequence.current)setDetailLoading(false)}
  }
  useEffect(()=>{if(initialId)void openItem(initialId)},[initialId]) // deep link da notificação
  async function change(action:'concluir'|'reabrir') {
    if(!selected || busy)return
    setBusy(true)
    try{
      await patch(selected.id,action)
      toast.success(action==='concluir'?'Personalização marcada como concluída.':'Personalização reaberta.')
      setSelected(null);void load()
    }catch(err){toast.error((err as Error).message)}
    finally{setBusy(false)}
  }
  return <section className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-bold flex items-center gap-2"><Gift className="size-6 text-primary"/>Gravatas personalizadas</h1>
      <p className="text-sm text-muted-foreground">Solicitações recebidas pelo agendamento do cliente, mesmo sem envio pelo WhatsApp.</p></div>
      <Button variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw className={loading?'size-4 animate-spin':'size-4'}/>Atualizar</Button>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Button variant={filter==='pendentes'?'default':'outline'} onClick={()=>{setFilter('pendentes');setPage(1)}}>Pendentes</Button>
      <Button variant={filter==='historico'?'default':'outline'} onClick={()=>{setFilter('historico');setPage(1)}}>Histórico completo</Button>
      <span className="text-sm text-muted-foreground ml-auto">{total} solicitações</span>
    </div>
    {error&&<p role="alert" className="rounded-lg border border-destructive p-4 text-destructive">{error}</p>}
    {loading?<p role="status" className="text-sm text-muted-foreground">Carregando solicitações...</p>:!error&&!items.length?<div className="rounded-xl border border-dashed p-8 text-center"><Gift className="mx-auto mb-3 size-8 text-muted-foreground"/><p>Nenhuma personalização {filter==='pendentes'?'pendente':'registrada'}.</p></div>:<div className="space-y-3">
      {items.map(item=><article key={item.id} className="rounded-xl border bg-card p-4 flex flex-wrap gap-3 items-center">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap gap-2 items-center"><h2 className="font-semibold break-words">{item.petName} · {item.cliente.nome}</h2>
          {!item.gravataVistaEm&&active(item)&&<Badge><Bell className="size-3 mr-1"/>Nova</Badge>}
          {item.gravataConcluidaEm&&<Badge variant="secondary">Concluída</Badge>}
          {!active(item)&&<Badge variant="outline">{item.status}</Badge>}</div>
          <p className="text-xs text-muted-foreground">{item.service} · {date(item.desiredAt)}</p>
          {item.gravataNome&&<p className="text-sm break-words">Nome: {item.gravataNome}</p>}
          <p className="text-xs text-muted-foreground">{money(item.gravataPrecoCentavos)} · {item.pagamento}</p>
        </div><Button variant="outline" size="sm" onClick={()=>void openItem(item.id)}>Abrir solicitação</Button>
      </article>)}
      {total>20&&<div className="flex items-center justify-between"><Button variant="outline" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Anterior</Button><span className="text-sm">Página {page} de {Math.ceil(total/20)}</span><Button variant="outline" disabled={page*20>=total} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div>}
    </div>}
    <Dialog open={detailLoading||!!selected} onOpenChange={open=>{if(!open&&!busy){detailSequence.current++;setSelected(null);setDetailLoading(false)}}}>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Detalhes da personalização</DialogTitle><DialogDescription>Solicitação do tutor vinculada ao agendamento.</DialogDescription></DialogHeader>
        {selected?<div className="space-y-4 text-sm">
          <p><strong>{selected.petName}</strong> · {selected.cliente.nome}</p>
          <p>Telefone: {selected.cliente.telefone || 'Não informado'} · {date(selected.desiredAt)}</p>
          <p>Serviço: {selected.service} · {selected.status}</p>
          <div className="rounded-lg border p-3 space-y-2">
            <p><strong>Nome na gravata:</strong> {selected.gravataNome || 'Não informado'}</p>
            <p className="break-words whitespace-pre-wrap"><strong>Ideia:</strong> {selected.gravataIdeia || 'Sem observações'}</p>
            {selected.gravataFoto&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(selected.gravataFoto)?<>
              <img src={selected.gravataFoto} alt="Foto enviada pelo tutor" className="max-h-64 max-w-full object-contain rounded-lg border"/>
              <a className="text-primary underline inline-flex gap-2 items-center" href={selected.gravataFoto} download={`gravata-${selected.id}.${selected.gravataFoto.split('/')[1].split(';')[0]}`}><ImageIcon className="size-4"/>Baixar imagem original</a>
            </>:<p className="text-muted-foreground">Nenhuma foto disponível.</p>}
          </div>
          <div className="rounded-lg bg-muted p-3 space-y-1"><p><strong>Valor da personalização:</strong> {money(selected.gravataPrecoCentavos)}</p><p>{selected.pagamento}</p><p>WhatsApp: {whatsappLabel[selected.gravataWhatsStatus] || selected.gravataWhatsStatus}</p></div>
          <p className="text-xs text-muted-foreground">Recebido em {date(selected.createdAt)}. Concluir registra apenas o atendimento da personalização, sem alterar cobrança ou agenda.</p>
          {active(selected)&&<Button disabled={busy} variant={selected.gravataConcluidaEm?'outline':'default'} onClick={()=>void change(selected.gravataConcluidaEm?'reabrir':'concluir')}><Check className="size-4"/>{selected.gravataConcluidaEm?'Reabrir solicitação':'Marcar como concluída'}</Button>}
        </div>:<p role="status">Carregando detalhes...</p>}
      </DialogContent>
    </Dialog>
  </section>
}
