'use client'
import {useEffect,useState} from 'react'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
type Nota={id:string;modelo:string;status:string;numero:number|null;serie:number|null;chaveAcesso:string|null}
type Venda={id:string;createdAt:string;total:number;canal:string;status:string;notaFiscal:Nota|null}
type Dados={total:number;items:Venda[];xmlIds:string[];truncado:boolean;resumo:{status:string;canal:string;_sum:{total:number|null};_count:{_all:number}}[]}
const brl=(n:number)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
export function ContabilidadeView(){
 const [mes,setMes]=useState(()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}).slice(0,7))
 const [dados,setDados]=useState<Dados|null>(null),[erro,setErro]=useState(''),[busca,setBusca]=useState(''),[refresh,setRefresh]=useState(0)
 useEffect(()=>{const c=new AbortController();setDados(null);setErro('');fetch('/api/admin/contabilidade?mes='+encodeURIComponent(mes),{signal:c.signal,cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);setDados(d)}).catch(e=>{if(!c.signal.aborted)setErro(e.message)});return()=>c.abort()},[mes,refresh])
 const itens=(dados?.items||[]).filter(v=>[v.id,v.canal,v.status,v.notaFiscal?.numero,v.notaFiscal?.chaveAcesso].some(x=>String(x||'').toLowerCase().includes(busca.toLowerCase())))
 function exportar(){
  if(!dados)return
  const cell=(v:unknown)=>'"'+String(v??'').replace(/^[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"'
  const rows=[['Venda','Data','Canal','Valor','Situação','Modelo','Número','Série','Situação fiscal','Chave'],...dados.items.map(v=>[v.id,new Date(v.createdAt).toLocaleDateString('pt-BR'),v.canal,v.total.toFixed(2).replace('.',','),v.status,v.notaFiscal?.modelo,v.notaFiscal?.numero,v.notaFiscal?.serie,v.notaFiscal?.status,v.notaFiscal?.chaveAcesso])]
  const u=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(';')).join('\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='matilha-contabilidade-'+mes+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)
 }
 return <section className="space-y-5"><div><p className="text-xs font-semibold uppercase text-primary">Acesso contábil</p><h1 className="text-2xl font-bold">Contabilidade</h1><p className="text-sm text-muted-foreground">Vendas, situação fiscal e XMLs armazenados. Consulta somente leitura, por mês da venda.</p></div>
 <div className="flex flex-wrap items-end gap-3"><label className="text-sm">Competência da venda<Input type="month" value={mes} onChange={e=>{if(e.target.value)setMes(e.target.value)}}/></label><Button variant="outline" onClick={()=>setRefresh(n=>n+1)}>Atualizar</Button><Button disabled={!dados||dados.truncado} onClick={exportar}>Exportar CSV</Button></div>
 {erro&&<p role="alert" className="text-destructive">{erro}</p>}{!dados&&!erro&&<p>Carregando...</p>}
 {dados&&<><div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{[['Vendas no mês',String(dados.total)],['Vendas concluídas',brl(dados.resumo.filter(x=>x.status==='concluida').reduce((s,x)=>s+(x._sum.total||0),0))],['XMLs disponíveis',String(dados.xmlIds.length)]].map(([l,n])=><div key={l} className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">{l}</p><p className="text-xl font-bold">{n}</p></div>)}</div>
 {dados.truncado&&<p role="alert">Mais de 5.000 vendas. Exportação bloqueada para evitar relatório incompleto.</p>}
 <Input aria-label="Buscar notas e vendas" placeholder="Buscar número, chave ou canal..." value={busca} onChange={e=>setBusca(e.target.value)}/>
 <div className="divide-y rounded-xl border bg-card">{itens.map(v=><div key={v.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0 flex-1"><p className="font-medium">{new Date(v.createdAt).toLocaleDateString('pt-BR')} · {v.canal} · {brl(v.total)}</p><p className="text-xs text-muted-foreground">{v.status} · {v.notaFiscal?('Modelo '+v.notaFiscal.modelo+' · '+(v.notaFiscal.numero??'sem número')+' · '+v.notaFiscal.status):'Sem nota registrada'}</p>{v.notaFiscal?.chaveAcesso&&<p className="break-all text-xs">{v.notaFiscal.chaveAcesso}</p>}</div>{v.notaFiscal&&dados.xmlIds.includes(v.notaFiscal.id)&&<div className="flex flex-wrap gap-2"><a className="rounded-md border px-3 py-2 text-sm font-medium" href={'/api/admin/contabilidade?xml='+encodeURIComponent(v.notaFiscal.id)}>Baixar XML</a>{v.notaFiscal.status==='autorizada'&&v.notaFiscal.modelo==='65'&&[58,80].map(mm=><a key={mm} className="rounded-md border px-3 py-2 text-sm" href={'/api/admin/contabilidade?pdf='+encodeURIComponent(v.notaFiscal!.id)+'&largura='+mm} target="_blank" rel="noopener noreferrer">DANFE {mm} mm</a>)}{v.notaFiscal.status==='autorizada'&&v.notaFiscal.modelo==='NFS-e'&&<a className="rounded-md border px-3 py-2 text-sm" href={'/api/admin/contabilidade?pdf='+encodeURIComponent(v.notaFiscal.id)} target="_blank" rel="noopener noreferrer">DANFSe PDF</a>}</div>}</div>)}{!itens.length&&<p className="p-5 text-sm text-muted-foreground">Nenhuma venda encontrada.</p>}</div></>}
 </section>
}
