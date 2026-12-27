'use client'
import {useEffect,useState} from 'react'
import {operacaoPadrao, type OperacaoConfig} from '@/lib/operacao-policy'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
export function OperacaoView(){
 const [config,setConfig]=useState<OperacaoConfig>(operacaoPadrao),[version,setVersion]=useState<string|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[authorization,setAuthorization]=useState('')
 const load=async()=>{try{const r=await fetch('/api/operacao',{cache:'no-store'});const j=await r.json();if(!r.ok||!('version'in j))throw Error(j.error||'Acesso restrito.');setConfig(j.config);setVersion(j.version);setReady(true)}catch(e){setMessage(String(e))}}
 useEffect(()=>{void load()},[])
 async function save(){setBusy(true);setMessage('');try{const r=await fetch('/api/operacao',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({config,version,...(!config.suspenso&&authorization?{autorizacaoReativacao:authorization}:{})})});const j=await r.json();if(!r.ok)throw Error(j.error);setVersion(j.version);setMessage('Configuração salva. Os agendamentos existentes foram preservados.')}catch(e){setMessage(e instanceof Error?e.message:'Falha ao salvar.')}finally{setBusy(false)}}
 return <section className="max-w-3xl space-y-5"><h1 className="text-2xl font-bold">Operação e disponibilidade</h1><p className="text-sm text-muted-foreground">Suspenda novas reservas sem cancelar os atendimentos existentes. A previsão de retorno é informativa e não reativa o site automaticamente.</p><div className="rounded-xl border p-4 space-y-4">
 <label className="flex gap-2"><input type="checkbox" checked={config.suspenso} onChange={e=>setConfig({...config,suspenso:e.target.checked})}/>Suspender agendamentos e cobranças online de atendimentos</label>
 {!config.suspenso&&<label className="block text-sm">Autorização expressa da Matilha Prado<Input value={authorization} onChange={e=>setAuthorization(e.target.value)} placeholder="Responsável, data e autorização de reativação"/></label>}
 <label className="flex gap-2"><input type="checkbox" checked={config.avisoAtivo} onChange={e=>setConfig({...config,avisoAtivo:e.target.checked})}/>Exibir aviso no primeiro destaque</label>
 <label className="block text-sm">Título<Input value={config.titulo} maxLength={100} onChange={e=>setConfig({...config,titulo:e.target.value})}/></label>
 <label className="block text-sm">Mensagem<textarea className="w-full min-h-36 rounded-md border p-3" maxLength={1000} value={config.mensagem} onChange={e=>setConfig({...config,mensagem:e.target.value})}/></label>
 <label className="block text-sm">Motivo interno<Input value={config.motivo} onChange={e=>setConfig({...config,motivo:e.target.value})}/></label>
 <label className="block text-sm">Previsão de retorno (horário de Brasília)<Input type="datetime-local" value={config.retorno?new Date(new Date(config.retorno).getTime()-10800000).toISOString().slice(0,16):''} onChange={e=>setConfig({...config,retorno:e.target.value?new Date(e.target.value+':00-03:00').toISOString():null})}/></label>
 <div className="grid gap-4 sm:grid-cols-3">{(['limiteDiario','limiteSimultaneo','intervaloMinutos'] as const).map((key,i)=><label key={key} className="text-sm">{['Limite diário','Limite simultâneo','Intervalo (minutos)'][i]}<Input type="number" min={i===2?0:1} value={config[key]??''} onChange={e=>setConfig({...config,[key]:e.target.value?Number(e.target.value):i===2?0:null})}/></label>)}</div>
 <p className="text-xs text-muted-foreground">Limites vazios preservam a capacidade existente por profissional. Configure conforme a capacidade real da loja.</p>
 <h2 className="font-semibold">Bloqueios emergenciais</h2>
 {config.bloqueios.map((b,i)=><div className="grid gap-2 rounded border p-3" key={i}>{(['inicio','fim'] as const).map(k=><label key={k}>{k==='inicio'?'Início':'Fim'} (Brasília)<Input type="datetime-local" value={new Date(new Date(b[k]).getTime()-10800000).toISOString().slice(0,16)} onChange={e=>{if(e.target.value)setConfig({...config,bloqueios:config.bloqueios.map((v,n)=>n===i?{...v,[k]:new Date(e.target.value+':00-03:00').toISOString()}:v)})}}/></label>)}<Input aria-label="Motivo do bloqueio" value={b.motivo} onChange={e=>setConfig({...config,bloqueios:config.bloqueios.map((v,n)=>n===i?{...v,motivo:e.target.value}:v)})}/><Button variant="outline" onClick={()=>setConfig({...config,bloqueios:config.bloqueios.filter((_,n)=>n!==i)})}>Remover bloqueio</Button></div>)}
 <Button variant="outline" onClick={()=>setConfig({...config,bloqueios:[...config.bloqueios,{inicio:new Date().toISOString(),fim:new Date(Date.now()+3600000).toISOString(),motivo:'Bloqueio emergencial'}]})}>Adicionar bloqueio</Button>
 </div><p role="status">{message}</p><Button disabled={!ready||busy} onClick={()=>void save()}>{busy?'Salvando…':'Salvar configuração'}</Button></section>
}
