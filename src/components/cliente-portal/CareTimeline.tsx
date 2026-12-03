import { groomingStages } from '@/lib/grooming-stages'
import { dateTime } from '@/components/atendimentos/FichaSections'
import type { ClientFicha } from './ClientFichasPet'
export function CareTimeline({ficha:f}:{ficha:ClientFicha}){
  const entries:[string,string|null|undefined][]=[['Agendado',f.processo.agendamento?.createdAt],['Check-in realizado',f.checkinSubmittedAt],...groomingStages.map(([k,label])=>[label,f.eventos?.find(e=>e.acao==='etapa_'+k)?.createdAt] as [string,string|undefined]),['Atendimento concluído',f.processo.status==='finalizado'?f.processo.fimAtendimento||f.checkoutFinalizadoAt:null]]
  return <ol aria-label="Etapas do atendimento" className="grid gap-2 text-xs">{entries.map(([label,at])=><li key={label} className="flex flex-wrap justify-between gap-x-3 border-l-2 pl-3" style={{borderColor:at?'#ac5108':'#d1d5db'}}><span className={at?'font-semibold':''}>{label}</span><span>{at?dateTime(at):'Sem registro'}</span></li>)}</ol>
}
