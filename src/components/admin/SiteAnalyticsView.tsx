'use client'
import {useEffect,useState} from 'react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {diaBrasilia} from '@/lib/agenda-horarios-portal'
import {ResponsiveContainer,LineChart,Line,XAxis,YAxis,Tooltip,CartesianGrid,Legend} from 'recharts'
type Data={cadastros:number;reservas:number;confirmados:number;pagos:number;cancelados:number;visitasRegistradas:number|null;receitaPedidosCriados:number;limitacao:string;servicos:Array<{servico:string;total:number}>;diario:Array<{dia:string;cadastros:number;solicitacoes:number}>}
export function SiteAnalyticsView(){
 const [inicio,setInicio]=useState(diaBrasilia(new Date())),[fim,setFim]=useState(diaBrasilia(new Date())),[data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false)
 async function load(){setLoading(true);setError('');setData(null);try{const r=await fetch('/api/admin/site-analytics?inicio='+inicio+'&fim='+fim,{cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error);setData(j)}catch(e){setError(e instanceof Error?e.message:'Falha ao consultar.')}finally{setLoading(false)}}
 useEffect(()=>{void load()},[inicio,fim])
 function preset(days:number){const now=new Date();setFim(diaBrasilia(now));setInicio(diaBrasilia(new Date(+now-(days-1)*86400000)))}
 const metrics=data?[['Cadastros · todos os canais',data.cadastros],['Solicitações criadas',data.reservas],['Atualmente confirmadas',data.confirmados],['Com pagamento aprovado',data.pagos],['Canceladas ou recusadas',data.cancelados],['Visitas registradas',data.visitasRegistradas??'Sem registros suficientes']]:[]
 return <section className="space-y-5"><h1 className="text-2xl font-bold">Analytics do Site</h1><div className="flex flex-wrap gap-2">{[[1,'Hoje'],[7,'Últimos 7 dias'],[30,'Últimos 30 dias']].map(([n,label])=><Button key={n} variant="outline" onClick={()=>preset(Number(n))}>{label}</Button>)}<Button variant="outline" onClick={()=>{const d=diaBrasilia(new Date(Date.now()-86400000));setInicio(d);setFim(d)}}>Ontem</Button><Button variant="outline" onClick={()=>{const d=diaBrasilia(new Date());setInicio(d.slice(0,8)+'01');setFim(d)}}>Mês atual</Button><Button variant="outline" onClick={()=>{setInicio('2026-12-23');setFim('2026-12-23')}}>23/12/2026</Button></div>
 <div className="flex flex-wrap items-end gap-3"><label className="text-sm">De<Input type="date" value={inicio} onChange={e=>setInicio(e.target.value)}/></label><label className="text-sm">Até<Input type="date" value={fim} onChange={e=>setFim(e.target.value)}/></label><Button onClick={()=>void load()} disabled={loading}>Atualizar</Button></div>
 {loading&&<p role="status">Consultando registros…</p>}{error&&<p role="alert" className="text-destructive">{error}</p>}
 {data&&<><p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950">{data.limitacao}</p><div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{metrics.map(([label,value])=><div className="rounded-xl border p-4" key={label}><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-xl font-bold">{value}</p></div>)}</div>
 <p className="text-sm">Receita aprovada dos pedidos do site criados no período: <b>{data.receitaPedidosCriados.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</b>. Este valor não representa o fluxo de caixa por data de recebimento.</p>
 <div className="h-72 w-full rounded-xl border p-3"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.diario}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="dia" tickFormatter={v=>String(v).slice(5)}/><YAxis allowDecimals={false}/><Tooltip/><Legend/><Line dataKey="cadastros" name="Cadastros" stroke="#b45309"/><Line dataKey="solicitacoes" name="Solicitações" stroke="#2563eb"/></LineChart></ResponsiveContainer></div>
 <details><summary className="text-sm cursor-pointer">Dados do gráfico</summary><table className="w-full text-sm"><thead><tr><th>Dia</th><th>Cadastros</th><th>Solicitações</th></tr></thead><tbody>{data.diario.map(d=><tr key={d.dia}><td>{d.dia}</td><td>{d.cadastros}</td><td>{d.solicitacoes}</td></tr>)}</tbody></table></details>
 <h2 className="font-semibold">Serviços mais solicitados</h2>{data.servicos.length?data.servicos.map(s=><div key={s.servico} className="flex justify-between border-b py-2 text-sm"><span>{s.servico}</span><b>{s.total}</b></div>):<p className="text-sm">Nenhuma solicitação registrada neste período.</p>}
 <p className="text-sm text-muted-foreground">Visitantes únicos, pageviews, dispositivos, origens e conversão: não disponíveis na fonte atual.</p></>}
 </section>
}
