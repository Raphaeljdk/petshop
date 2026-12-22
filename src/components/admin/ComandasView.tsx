'use client'
import {useEffect,useState} from 'react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {ComandaAtendimento} from '@/components/atendimentos/ComandaAtendimento'
import {AgendaComandaDialog} from '@/components/agendamentos/AgendaComandaDialog'
import {FrenteCaixa} from './FrenteCaixa'
import {aguardandoPagamento,type AgendaCalendarEntry} from '@/components/agendamentos/AgendaCalendar'
type Proc={id:string;servico:string;status:string;createdAt:string;valorServico:number;comandaFechadaEm?:string|null;pet:{nome:string;cliente:{nome:string}}}
export function ComandasView(){
 const [items,setItems]=useState<Proc[]>([]),[agenda,setAgenda]=useState<AgendaCalendarEntry[]>([]),[erro,setErro]=useState(''),[busca,setBusca]=useState(''),[aberta,setAberta]=useState(''),[agendamento,setAgendamento]=useState<AgendaCalendarEntry|null>(null),[refresh,setRefresh]=useState(0),[historico,setHistorico]=useState(false)
 useEffect(()=>{const c=new AbortController();setErro('');const obter=async(url:string)=>{const r=await fetch(url,{cache:'no-store',signal:c.signal});if(!r.ok)throw Error('Não foi possível carregar as comandas.');return r.json()};const inicio=new Date();inicio.setHours(0,0,0,0);const fim=new Date(inicio);fim.setDate(fim.getDate()+7);Promise.all([obter('/api/processos'),obter('/api/agendamentos?inicio='+encodeURIComponent(inicio.toISOString())+'&fim='+encodeURIComponent(fim.toISOString()))]).then(([p,a])=>{setItems(p);setAgenda(a.items||[])}).catch(e=>{if(!c.signal.aborted)setErro(e.message)});return()=>c.abort()},[refresh])
 const [balcao,setBalcao]=useState(false)
 const filtro=busca.toLowerCase()
 return <section className="space-y-5"><div><p className="text-xs font-semibold uppercase text-primary">Recepção e caixa</p><h1 className="text-2xl font-bold">Comandas e frente de caixa</h1><p className="text-sm text-muted-foreground">Registre o atendimento no balcão e confira o pagamento na maquininha.</p></div>
 <Button onClick={()=>setBalcao(!balcao)}>{balcao?'Voltar às comandas':'+ Atendimento presencial'}</Button>
 {balcao&&<FrenteCaixa onOpen={id=>{setBalcao(false);setBusca('');setHistorico(false);setAberta(id);setRefresh(n=>n+1)}}/>}
 <div className="flex flex-wrap gap-2"><Input className="flex-1 min-w-40" placeholder="Buscar pet, tutor ou serviço..." value={busca} onChange={e=>setBusca(e.target.value)}/><Button variant="outline" onClick={()=>setRefresh(n=>n+1)}>Atualizar</Button><Button variant="outline" onClick={()=>setHistorico(v=>!v)}>{historico?'Ver abertas':'Ver encerradas'}</Button></div>
 {erro&&<p role="alert" className="text-destructive">{erro}</p>}
 <h2 className="font-semibold">{historico?'Comandas encerradas':'Comandas em aberto'}</h2>
 {items.filter(p=>Boolean(p.comandaFechadaEm)===historico&&p.status!=='cancelado'&&[p.pet.nome,p.pet.cliente.nome,p.servico].some(x=>x.toLowerCase().includes(filtro))).map(p=><div key={p.id} className="rounded-xl border bg-card p-4 space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">{p.pet.nome} · {p.servico}</p><p className="text-xs text-muted-foreground">{p.pet.cliente.nome} · {p.status} · {p.valorServico.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</p></div><Button size="sm" variant="outline" onClick={()=>setAberta(aberta===p.id?'':p.id)}>{aberta===p.id?'Recolher':'Abrir comanda'}</Button></div>{aberta===p.id&&<ComandaAtendimento processoId={p.id} equipe/>}</div>)}
 {!historico&&<><h2 className="font-semibold">Agendamentos dos próximos 7 dias</h2><div className="grid gap-3 sm:grid-cols-2">{agenda.filter(a=>!aguardandoPagamento(a)&&['agendado','confirmado'].includes(a.status)&&[a.pet.nome,a.cliente.nome,a.servico].some(x=>x.toLowerCase().includes(filtro))).map(a=><div key={a.id} className="rounded-xl border bg-card p-4"><p className="font-medium">{a.pet.nome} · {a.servico}</p><p className="text-xs text-muted-foreground">{a.cliente.nome} · {new Date(a.dataHora).toLocaleString('pt-BR')}</p><Button className="mt-3" size="sm" onClick={()=>setAgendamento(a)}>Abrir atendimento</Button></div>)}</div></>}
 {agendamento&&<AgendaComandaDialog item={agendamento} onClose={()=>{setAgendamento(null);setRefresh(n=>n+1)}}/>}
 </section>
}
