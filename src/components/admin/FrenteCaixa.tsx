'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Pet = { id:string; nome:string; cliente:{nome:string} }

export function FrenteCaixa({onOpen}:{onOpen:(id:string)=>void}) {
  const [pets,setPets] = useState<Pet[]>([])
  const [busca,setBusca] = useState('')
  const [petId,setPetId] = useState('')
  const [erro,setErro] = useState('')
  const [busy,setBusy] = useState(false)
  const [chave] = useState(()=>crypto.randomUUID())
  useEffect(()=>{
    const controller = new AbortController()
    fetch('/api/pets',{signal:controller.signal,cache:'no-store'})
      .then(async r=>{
        if(!r.ok) throw Error()
        setPets(await r.json())
      }).catch(()=>{if(!controller.signal.aborted)setErro('Falha ao carregar os pets. Feche o formulário e tente novamente.')})
    return ()=>controller.abort()
  },[])
  const opcoes = pets.filter(p=>(p.nome+' '+p.cliente.nome).toLowerCase().includes(busca.toLowerCase().trim()))
  return <form className="rounded-xl border bg-card p-4 space-y-3" onSubmit={async e=>{
    e.preventDefault()
    if(busy)return
    const dados = new FormData(e.currentTarget)
    const servico = String(dados.get('servico')).trim()
    const valorServico = Number(String(dados.get('valor')).replace(',','.'))
    if(!petId || servico.length<2 || !(valorServico>0))return setErro('Selecione o pet e confira o serviço e o valor.')
    setBusy(true)
    setErro('')
    try {
      const r=await fetch('/api/processos',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({petId,servico,valorServico,balcaoId:chave})})
      const data=await r.json()
      if(!r.ok || !data.id)throw Error(data.error||'Confira as comandas antes de tentar novamente.')
      onOpen(data.id)
    }catch(e){setErro(e instanceof Error?e.message:'Não foi possível abrir a comanda.')}
    finally{setBusy(false)}
  }}>
    <h2 className="font-semibold">Novo atendimento presencial</h2>
    <p className="text-sm text-muted-foreground">Se já existe uma reserva, abra o atendimento pela agenda abaixo. Para banho e tosa, mantenha o check-in do tutor.</p>
    <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2 text-sm">
      <label>Buscar tutor ou pet<Input value={busca} onChange={e=>{setBusca(e.target.value);setPetId('')}}/></label>
      <label>Pet e tutor<select required className="block w-full rounded-md border bg-background h-9" value={petId} onChange={e=>setPetId(e.target.value)}>
        <option value="">Selecione</option>
        {opcoes.map(p=><option key={p.id} value={p.id}>{p.nome} · {p.cliente.nome}</option>)}
      </select></label>
      <label>Serviço<Input required name="servico" maxLength={140} placeholder="Ex. Banho"/></label>
      <label>Valor (R$)<Input required name="valor" inputMode="decimal" pattern="[0-9]{1,7}([.,][0-9]{1,2})?" placeholder="0,00"/></label>
    </fieldset>
    {erro&&<p role="alert" className="text-sm text-destructive">{erro}</p>}
    <Button disabled={busy||!petId} type="submit">{busy?'Abrindo…':'Abrir comanda presencial'}</Button>
  </form>
}
