'use client'
import {useState} from 'react'
import {Button} from '@/components/ui/button'
export function NfseDiagnostico(){
 const [ocupado,setOcupado]=useState(false),[resultado,setResultado]=useState<Record<string,unknown>|null>(null)
 async function consultar(){
  setOcupado(true);setResultado(null)
  try{const r=await fetch('/api/admin/fiscal/nfse',{cache:'no-store'});setResultado(await r.json())}
  catch{setResultado({error:'Consulta indisponível.'})}
  finally{setOcupado(false)}
 }
 return <div className="space-y-2 rounded-lg border p-3 text-sm">
  <p className="font-medium">Conexão com a NFS-e Nacional</p>
  <p className="text-xs text-muted-foreground">Consultar o convênio do município em homologação usando o A1 cadastrado. Não transmite DPS nem cria notas.</p>
  <Button size="sm" variant="outline" disabled={ocupado} onClick={()=>void consultar()}>{ocupado?'Consultando…':'Testar conexão e consultar município'}</Button>
  {resultado&&<div role="status" className="space-y-1"><p>{String(resultado.error||resultado.mensagem||'Consulta concluída.')}</p>{resultado.parametros!=null&&<details><summary>Parâmetros recebidos</summary><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(resultado.parametros,null,2)}</pre></details>}</div>}
 </div>
}
