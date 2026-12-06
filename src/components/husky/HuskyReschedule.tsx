'use client'
import {useEffect,useState} from 'react'
import {AgendaDateTimePicker} from '@/components/cliente-portal/AgendaDateTimePicker'
import {portalRequest} from '@/components/cliente-portal/ExperienceProvider'
import {slugServico} from '@/lib/catalogo-servicos-matilha'

type Reserva={id:string;dataHora:string;petId:string;pet:{nome:string};servico:string;status:string}
const formato=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})
export default function HuskyReschedule(){
  const [reservas,setReservas]=useState<Reserva[]|null>(null)
  const [id,setId]=useState(''),[horario,setHorario]=useState('')
  const [aviso,setAviso]=useState(''),[enviando,setEnviando]=useState(false)
  const [consulta,setConsulta]=useState(0)
  useEffect(()=>{
    const ctl=new AbortController()
    portalRequest<Reserva[]>('/api/cliente/agendamentos',{signal:ctl.signal})
      .then(rows=>{if(!ctl.signal.aborted)setReservas(rows.filter(r=>['agendado','confirmado'].includes(r.status)&&Date.parse(r.dataHora)>Date.now()))})
      .catch(()=>{if(!ctl.signal.aborted)setAviso('Não foi possível carregar sua agenda.')})
    return ()=>ctl.abort()
  },[consulta])
  const item=reservas?.find(r=>r.id===id)
  const novo=horario?new Date(horario+':00-03:00'):null
  async function confirmar(){
    if(!item||!novo||enviando)return
    setEnviando(true)
    try{
      const result=await portalRequest<{dataHora:string}>('/api/cliente/agendamentos/'+encodeURIComponent(item.id),{
        method:'PATCH',body:JSON.stringify({anterior:item.dataHora,novo:novo.toISOString(),confirmar:true})
      })
      setAviso('Remarcação confirmada para '+formato.format(new Date(result.dataHora))+'.')
    }catch(e){setAviso((e as Error).message)}
    finally{setId('');setHorario('');setEnviando(false);setReservas(null);setConsulta(n=>n+1)}
  }
  return <section aria-label="Remarcar atendimento" className="space-y-3">
    <p role="status">{aviso}</p>
    {reservas===null ? <button onClick={()=>setConsulta(n=>n+1)}>Atualizar agenda</button> : reservas.length===0 ? <p>Você não tem atendimentos futuros disponíveis para remarcação.</p> :
      <label>Atendimento<select disabled={enviando} value={id} className="block w-full rounded border p-2" onChange={e=>{setId(e.target.value);setHorario('');setAviso('')}}>
        <option value="">Selecione um atendimento</option>
        {reservas.map(r=><option key={r.id} value={r.id}>{r.pet.nome} · {r.servico} · {formato.format(new Date(r.dataHora))}</option>)}
      </select></label>}
    {item&&<AgendaDateTimePicker key={item.id} agendamentoId={item.id} petKey={item.petId} servicoChave={slugServico(item.servico)} value={horario} onChange={setHorario} disabled={enviando}/>}
    {item&&novo&&<><p>{item.pet.nome} · {item.servico}. Trocar de {formato.format(new Date(item.dataHora))} para <strong>{formato.format(novo)}</strong> (Brasília)?</p>
    <button className="min-h-11 rounded bg-foreground px-3 text-background" disabled={enviando||novo.getTime()===Date.parse(item.dataHora)} onClick={confirmar}>{enviando?'Confirmando…':'Confirmar troca de horário'}</button></>}
  </section>
}
