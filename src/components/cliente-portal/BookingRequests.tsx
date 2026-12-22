'use client'
import { useCallback, useEffect, useState } from 'react'
import { CalendarCheck2, CalendarClock, Camera, Gift } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { trackStoreEvent } from '@/lib/storefront-events'
import { portalRequest } from './ExperienceProvider'
import { matilhaWhatsAppUrl } from '@/lib/matilha-contact'
import { toast } from 'sonner'
import { AgendaDateTimePicker } from './AgendaDateTimePicker'
import { horarioSolicitavel } from '@/lib/agenda-horarios-portal'
import { bookingDeposit, type BookingPaymentMode } from '@/lib/booking-payment'
import { combinarServicos, separadorReserva } from '@/lib/servicos-reserva'
import { PagamentoCheckout } from './PagamentoCheckout'

export type Booking = {
  id: string
  petName: string
  service: string
  desiredAt: string
  status: string
  confirmedAt: string | null
  confirmationRef: string | null
  reply: string | null
  gravataNome?: string | null
  gravataFoto?: string | null
  gravataIdeia?: string | null
  sinalCentavos?:number|null
  servicoPrecoCentavos?: number | null
  gravataWhatsStatus?: string
  pagamentoVenda?: {id:string;total:number;status:string;mercadoPagoStatus:string|null}|null
  gravataPrecoCentavos?: number
  pagamentoOnlineObrigatorio?: boolean
  cliente?: { nome: string }
}

type OpcaoServico = { chave: string; nome: string; precoCentavos: number; duracaoMinutos: number }
type CatalogoDisponivel = { motivo: string | null; servicos: OpcaoServico[]; opcoes?: OpcaoServico[]; pendentes?: Array<{chave:string;nome:string}> }

type DirectBookingConfig = {
  configured: boolean
  writeConfigured: boolean
  services: Array<{ id: number; nome: string }>
  fallback: string | null
  catalogo?: CatalogoDisponivel
}

const dateLabel = (value: string) =>
  new Date(value).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  })

export function BookingRequests({onBooked,versao=0}:{onBooked?:()=>void;versao?:number}={}) {
  const [bookings, setBookings] = useState<Booking[]>([])
  const [historicoServicos, setHistoricoServicos] = useState<Array<{ petId: string; servico: string; status: string; dataHora: string }>>([])
  const [pets, setPets] = useState<{ id: string; nome: string; raca?:string|null; ativo?:boolean }[]>([])
  const [direct, setDirect] = useState<DirectBookingConfig>({
    configured: false,
    writeConfigured: false,
    services: [],
    fallback: 'solicitacao-equipe',
  })
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [petKey, setPetKey] = useState('')
  const [profissionalId,setProfissionalId]=useState("")
  const [profissionais,setProfissionais]=useState<{id:string;nome:string}[]>([])
  useEffect(()=>{if(!petKey)return;let active=true;portalRequest<{profissionais?:{id:string;nome:string}[]}>("/api/cliente/agendamentos/servicos?"+new URLSearchParams({petKey})).then(r=>{if(active)setProfissionais(r.profissionais??[])}).catch(()=>{if(active)setProfissionais([])});return()=>{active=false}},[petKey])
  const [service, setService] = useState('')
  const [catalogo, setCatalogo] = useState<CatalogoDisponivel | null>(null)
  const [consultando, setConsultando] = useState(false)
  const [erroCatalogo, setErroCatalogo] = useState('')
  const [horarioConsultado,setHorarioConsultado]=useState('')
  const [serviceId, setServiceId] = useState('')
  const [desired, setDesired] = useState('')
  const [notes, setNotes] = useState('')
  const [gravataNome,setGravataNome]=useState('')
  const [personalizar, setPersonalizar] = useState(false)
  const [gravataFoto, setGravataFoto] = useState<string | null>(null)
  const [fotoBusy, setFotoBusy] = useState(false)
  const [gravataIdeia,setGravataIdeia]=useState('')
  const [modalidade, setModalidade] = useState<BookingPaymentMode>('integral')
  const [pagamento,setPagamento]=useState<{id:string;total:number}|null>(null)

  const load = useCallback(
    () =>
      Promise.all([
        portalRequest<Booking[]>('/api/cliente/solicitacoes-agendamento'),
        portalRequest<{ id: string; nome: string; raca?:string|null; ativo?:boolean }[]>('/api/cliente/pets'),
        portalRequest<DirectBookingConfig>('/api/cliente/agendamentos/servicos'),
        portalRequest<Array<{ petId: string; servico: string; status: string; dataHora: string }>>('/api/cliente/agendamentos').catch(() => []),
      ])
        .then(([rows, animals, bookingConfig, historico]) => {
          setHistoricoServicos(Array.isArray(historico) ? historico : [])
          setBookings(rows)
          setPets(animals.filter(p=>p.ativo!==false))
          setDirect(bookingConfig)
          setServiceId((current) =>
            current ||
            (bookingConfig.services[0]?.id
              ? String(bookingConfig.services[0].id)
              : ''),
          )
          setReady(true)
        })
        .catch(() => setReady(false)),
    [],
  )

  useEffect(() => {
    void load()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 60000)
    return () => clearInterval(timer)
  }, [load,versao])

  useEffect(() => {
    let cancelado = false
    setErroCatalogo(''); setHorarioConsultado('')
    if (!petKey) { setCatalogo(null);setConsultando(false); return }
    const quando=desired?new Date(desired+':00-03:00'):null
    const valido=Boolean(quando&&horarioSolicitavel(quando))
    if(desired&&!valido)setErroCatalogo('Escolha uma data futura nos próximos seis meses.')
    setConsultando(true)
    portalRequest<DirectBookingConfig>('/api/cliente/agendamentos/servicos?petKey='+encodeURIComponent(petKey)+(valido&&quando?'&quando='+encodeURIComponent(quando.toISOString()):''))
      .then(data=>{if(!cancelado){setCatalogo(data.catalogo??null);if(valido)setHorarioConsultado(desired)}})
      .catch(e=>{if(!cancelado)setErroCatalogo(e instanceof Error?e.message:'Erro na consulta.')})
      .finally(()=>{if(!cancelado)setConsultando(false)})
    return ()=>{cancelado=true}
  }, [petKey, desired])

  if (!ready) return null

  const directMode =
    direct.configured && (petKey ? petKey.startsWith('zetta:') : pets.every((pet) => pet.id.startsWith('zetta:')))

  const sugestoesRecentes = Array.from(new Set(historicoServicos
    .filter(item => item.petId === petKey && item.status === 'concluido' && item.servico.trim())
    .sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime())
    .map(item => item.servico.trim()))).slice(0, 4)

  const disponiveis = catalogo?.opcoes ?? catalogo?.servicos ?? []
  const selecionado = combinarServicos(disponiveis, service)
  const nomes = service ? service.split(separadorReserva) : []
  function alternarServico(nome: string) {
    const proxima = (nomes.includes(nome) ? nomes.filter(n => n !== nome) : [...nomes, nome]).join(separadorReserva)
    if (proxima && !combinarServicos(disponiveis, proxima)) {
      toast.error('Esta combinação excede o limite da agenda. Selecione menos serviços.')
      return
    }
    setService(proxima)
    setDesired('')
    setHorarioConsultado('')
    if (!proxima.toLowerCase().includes('banho')) setPersonalizar(false)
  }
  const horarioDisponivel=Boolean(desired&&horarioConsultado===desired&&selecionado?.itens.every(item=>catalogo?.servicos.some(s=>s.chave===item.chave)))
  const racaPet=pets.find(p=>p.id===petKey)?.raca
  const banho = Boolean(selecionado?.nome.toLowerCase().includes('banho'))
  const adicional = banho && personalizar ? 500 : 0
  const whatsapp = matilhaWhatsAppUrl('Olá! Gostaria de consultar serviços e horários para ' + (pets.find(p => p.id === petKey)?.nome || 'meu pet') + (desired ? ' em ' + desired.replace('T', ' às ') : '') + '.')
  const preco = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

  return (
    <Card>
      <CardContent className="space-y-5 p-5 sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            {directMode ? (
              <CalendarCheck2 className="size-5 text-primary" />
            ) : (
              <CalendarClock className="size-5 text-primary" />
            )}
            {directMode ? 'Agendar direto no Siggma' : 'Agendar pelo portal'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {directMode
              ? 'Escolha pet, serviço, data e horário. O Siggma valida o expediente antes de confirmar.'
              : 'Selecione um ou mais serviços para o mesmo pet. Escolha um horário para a visita e pague tudo de uma vez.'}
          </p>
        </div>

        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy || (!directMode && (!selecionado || !horarioDisponivel || consultando || pagamento))) return
            setBusy(true)
            try {
              if (directMode) {
                const booked=await portalRequest<{id?:string}>('/api/cliente/agendamentos', {
                  method: 'POST',
                  body: JSON.stringify({
                    petId: petKey,
                    servicoId: Number(serviceId),
                    quando: desired,
                    observacoes: notes,
                  }),
                })
                if(booked.id) trackStoreEvent('schedule',{id:booked.id})
                toast.success('Agendamento confirmado pelo Siggma.')
                setDesired('')
                setNotes('')
                window.setTimeout(() => window.location.reload(), 700)
              } else {
                const reserva=await portalRequest<Booking>('/api/cliente/solicitacoes-agendamento', {
                  method: 'POST',
                  body: JSON.stringify({
                    modalidade,
                    petKey,
                    service,
                    precoVisto: selecionado?.precoCentavos,
                    minutosVistos: selecionado?.duracaoMinutos,
                    ...(profissionalId?{profissionalId}:{}),
                    desiredAt: new Date(desired + ':00-03:00').toISOString(),
                    notes,
                    ...(banho && personalizar && (gravataFoto||gravataNome.trim()) ? { ...(gravataFoto?{gravataFoto}:{}), ...(gravataNome.trim()?{gravataNome:gravataNome.trim()}:{}), gravataIdeia } : {}),
                  }),
                })
                trackStoreEvent(reserva.status==='confirmado'?'schedule':'booking_request',{id:reserva.id})
                toast.success('Horário reservado. Conclua o pagamento para confirmar o agendamento.')
                onBooked?.()
                setDesired('')
                setService(''); setNotes(''); setPersonalizar(false); setGravataFoto(null); setGravataNome(''); setGravataIdeia('')
                await load()
                try{const v=await portalRequest<{id:string;total:number;status:string}>('/api/cliente/solicitacoes-agendamento/pagamento',{method:'POST',body:JSON.stringify({id:reserva.id})});if(v.status==='pendente')setPagamento(v);await load()}catch(e){toast.error('Seu horário está reservado, aguardando pagamento. '+(e instanceof Error?e.message:'Abra o pagamento em Meus Agendamentos.'))}
              }
            } catch (error) {
              toast.error((error as Error).message)
            } finally {
              setBusy(false)
            }
          }}
        >
          <div>
            <label htmlFor="request-pet" className="text-sm font-medium">Pet</label>
            <select
              id="request-pet"
              required
              className="mt-1 h-11 w-full rounded-md border bg-background px-3"
              value={petKey}
              onChange={(e) => { setDesired('');setPetKey(e.target.value); setCatalogo(null); setService('');setHorarioConsultado('');setPersonalizar(false);setGravataFoto(null);setGravataNome('');setGravataIdeia('') }}
            >
              <option value="">Selecione seu pet</option>
              {pets.map((p) => (
                <option key={p.id} value={p.id}>{p.nome}{p.raca?' · '+p.raca:''}</option>
              ))}
            </select>
            {petKey&&<p className="mt-1 text-xs text-muted-foreground">Raça: {racaPet||'Não informada no cadastro do pet'}</p>}
          </div>

          <div>
            <span id="servicos-label" className="text-sm font-medium">Serviços da visita</span>
            {directMode ? (
              <select
                id="request-service" aria-labelledby="servicos-label"
                required
                className="mt-1 h-11 w-full rounded-md border bg-background px-3"
                value={serviceId}
                onChange={(e) => {setDesired('');setServiceId(e.target.value)}}
              >
                <option value="">Selecione o serviço</option>
                {direct.services.map((item) => (
                  <option key={item.id} value={item.id}>{item.nome}</option>
                ))}
              </select>
            ) : (
              <div role="group" aria-labelledby="servicos-label" className="mt-1 max-h-72 divide-y overflow-y-auto rounded-xl border">
                {disponiveis.map(s => <label key={s.chave} className={'flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 text-sm '+(nomes.includes(s.nome)?'bg-primary/10':'')}>
                  <input type="checkbox" className="size-4 shrink-0 accent-primary" disabled={busy || consultando} checked={nomes.includes(s.nome)} onChange={()=>alternarServico(s.nome)} />
                  <span className="min-w-0 flex-1">{s.nome}<span className="block text-xs text-muted-foreground">{s.duracaoMinutos} min</span></span>
                  <strong className="whitespace-nowrap tabular-nums">{preco(s.precoCentavos)}</strong>
                </label>)}
              </div>
            )}
            {!directMode && (
              <>
                {selecionado && <p className="mt-1 text-xs text-muted-foreground">{selecionado.itens.length} {selecionado.itens.length === 1 ? 'serviço' : 'serviços'} · {selecionado.duracaoMinutos} min · {preco(selecionado.precoCentavos)}</p>}
                {!petKey&&<p className="mt-1 text-xs text-muted-foreground">Escolha o pet para consultar os serviços.</p>}
                {selecionado&&!desired&&<p className="mt-1 text-xs text-muted-foreground">Agora escolha a data e o horário.</p>}
                {selecionado&&desired&&consultando&&<p className="mt-1 text-xs text-muted-foreground">Conferindo disponibilidade da equipe...</p>}
                {selecionado&&desired&&!consultando&&horarioConsultado===desired&&<p className={'mt-1 text-xs '+(horarioDisponivel?'text-green-700':'text-amber-700')}>{horarioDisponivel?'Horário disponível para agendamento.':'Serviço cadastrado, mas sem profissional disponível neste horário. Escolha outro horário ou fale com a equipe.'}</p>}
                {erroCatalogo && <p className="mt-1 text-xs text-destructive">{erroCatalogo}</p>}
                {catalogo&&!disponiveis.length&&<p className="mt-1 text-xs text-muted-foreground">{catalogo.motivo==='servicos-pendentes'?'A equipe ainda precisa confirmar os preços e tempos dos serviços.':'Não encontramos serviços cadastrados para esta raça.'}</p>}
                {!!catalogo?.pendentes?.length&&<div className="mt-2 rounded-md border p-2 text-xs text-muted-foreground"><p className="font-medium">Serviços cadastrados para esta raça, sob consulta:</p><p className="mt-1">{catalogo.pendentes.map(s=>s.nome).join(" · ")}</p></div>}
                {petKey && !consultando && (!disponiveis.length||(!!selecionado&&!!desired&&!horarioDisponivel)) && <Button asChild variant="outline" size="sm" className="mt-2"><a href={whatsapp} target="_blank" rel="noopener noreferrer">Consultar pelo WhatsApp</a></Button>}
                {sugestoesRecentes.length > 0 && <div className="mt-2 space-y-1">
                  <p className="text-xs font-medium">Últimos serviços concluídos deste pet</p>
                  <div className="flex flex-wrap gap-1.5">
                    {sugestoesRecentes.map(nome => <Button key={nome} type="button" size="sm" variant="outline" disabled={busy || !disponiveis.some(s => s.nome === nome)} onClick={() => alternarServico(nome)}>{nome}</Button>)}
                  </div>
                </div>}
              </>
            )}
          </div>

          {!directMode&&petKey&&<div className="space-y-1"><label htmlFor="request-profissional" className="text-sm font-medium">Profissional de preferência</label><select id="request-profissional" className="h-11 w-full rounded-md border bg-background px-3" value={profissionalId} onChange={e=>{setProfissionalId(e.target.value);setDesired('');setHorarioConsultado('')}}><option value="">Sem preferência</option>{profissionais.map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}</select></div>}
          <div>
            <AgendaDateTimePicker profissionalId={profissionalId} key={profissionalId+'|'+petKey+'|'+(directMode?serviceId:service)} petKey={petKey} servicoChave={directMode?serviceId:selecionado?.chave||''} direct={directMode} value={desired} disabled={busy} onChange={v=>{setDesired(v);setHorarioConsultado('')}}/>
          </div>

          <div>
            <label htmlFor="request-notes" className="text-sm font-medium">Observações</label>
            <Textarea
              id="request-notes"
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {!directMode && banho && <section className="sm:col-span-2 rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
            <div className="flex items-center gap-2"><Gift className="size-5 text-primary"/><h3 className="font-semibold">Personalize sua gravata</h3><span className="ml-auto font-semibold text-primary">+ R$ 5,00</span></div>
            <p className="text-sm text-muted-foreground">Uma gravata normal já está inclusa no banho, sem custo adicional. A personalização com foto, nome ou ambos é opcional.</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={personalizar} onChange={e=>{setPersonalizar(e.target.checked);if(!e.target.checked){setGravataFoto(null);setGravataNome('');setGravataIdeia('')}}}/>Quero personalizar minha gravata com foto, nome ou os dois</label>
            {personalizar&&<div className="space-y-1"><label htmlFor="gravata-nome" className="text-sm font-medium">Nome para personalizar (opcional)</label><Input id="gravata-nome" maxLength={80} placeholder="Ex.: Gyda" value={gravataNome} onChange={e=>setGravataNome(e.target.value)}/><p className="text-xs text-muted-foreground">Informe um nome, envie uma foto ou escolha os dois pelo mesmo valor de R$ 5,00.</p></div>}
            {personalizar && <div className="space-y-2"><label htmlFor="gravata-foto" className="flex items-center gap-2 text-sm font-medium"><Camera className="size-4"/>Envie a foto (opcional)</label><Input id="gravata-foto" type="file" accept="image/jpeg,image/png,image/webp" disabled={fotoBusy||busy} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setFotoBusy(true);setGravataFoto(null);let url='';try{if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>2900000)throw Error('Envie JPG, PNG ou WebP de até 2,9 MB.');url=URL.createObjectURL(file);const img=new Image();img.src=url;await img.decode();const foto=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(Error('Foto inválida.'));reader.onerror=()=>reject(Error('Não foi possível ler a foto.'));reader.readAsDataURL(file)});if(foto.length>4000000)throw Error('Escolha uma foto menor.');setGravataFoto(foto)}catch(e){toast.error(e instanceof Error?e.message:'Foto inválida.')}finally{if(url)URL.revokeObjectURL(url);setFotoBusy(false)}}}/>{gravataFoto&&<img src={gravataFoto} alt="Prévia da foto para a gravata" className="size-24 rounded-lg object-contain border"/>}</div>}
            {personalizar&&<div className="space-y-2"><label htmlFor="gravata-ideia" className="text-sm font-medium">Nos informe sua ideia</label><Textarea id="gravata-ideia" rows={3} maxLength={400} placeholder="Ex.: tema de aniversário, nome do pet, cores favoritas ou uma frase especial..." value={gravataIdeia} onChange={e=>setGravataIdeia(e.target.value)}/><p className="text-xs text-muted-foreground">A gravata será preparada pela equipe após a confirmação do pagamento integral e colocada no seu pet ao finalizar o banho. O nome, a foto e a ideia ficam registrados no agendamento.</p></div>}
          </section>}
          {!directMode && selecionado && <fieldset className="space-y-2 rounded-lg border p-3 sm:col-span-2">
            <legend className="px-1 text-sm font-semibold">Quanto deseja pagar agora?</legend>
            <div className="space-y-1 text-sm" aria-live="polite">
              {selecionado.itens.map(s=><div key={s.chave} className="flex justify-between gap-2"><span>{s.nome}</span><span>{preco(s.precoCentavos)}</span></div>)}
              {!!adicional && <div className="flex justify-between"><span>Gravata personalizada</span><span>{preco(adicional)}</span></div>}
              <strong className="flex justify-between border-t pt-2"><span>Total da visita</span><span>{preco(selecionado.precoCentavos + adicional)}</span></strong>
            </div>
            {(['integral','sinal'] as const).map(mode => {
              const total = selecionado.precoCentavos + adicional
              const valor = bookingDeposit(total, mode) ?? total
              return <label key={mode} className="flex items-start gap-2 text-sm">
                <input type="radio" name="modalidade" value={mode} checked={modalidade === mode} onChange={() => setModalidade(mode)} />
                <span>{mode === 'integral' ? 'Pagar integral' : 'Pagar sinal de 50%'} · <strong>{preco(valor)}</strong>
                  {mode === 'sinal' && <span className="block text-xs text-muted-foreground">{preco(total - valor)} restantes na comanda</span>}
                </span>
              </label>
            })}
            <p className="text-xs text-muted-foreground">Reserve o horário e pague via Pix ou cartão para confirmar.</p>
          </fieldset>}
          <Button
            type="submit"
            disabled={
              busy || !!pagamento || fotoBusy || (banho && personalizar && !gravataFoto && !gravataNome.trim()) ||
              !pets.length ||
              (directMode ? (!desired || !serviceId || !petKey.startsWith('zetta:')) : (consultando || !selecionado || !horarioDisponivel))
            }
          >
            {busy
              ? 'Enviando...'
              : directMode
                ? 'Reservar e pagar'
                : 'Reservar e pagar'}
          </Button>
        </form>

        {pagamento&&<PagamentoCheckout key={pagamento.id} vendaId={pagamento.id} total={pagamento.total} onAprovado={()=>{setPagamento(null);void load();onBooked?.()}} onCancelar={()=>{setPagamento(null);void load()}}/>}

        {!pets.length && (
          <p className="text-sm text-muted-foreground">
            Cadastre seu pet ou peça à loja para vinculá-lo à sua conta.
          </p>
        )}

        <div className="space-y-3" aria-live="polite">
          {bookings.map((b) => (
            <div key={b.id} className="rounded-xl border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{b.petName} · {b.service}</h3>
                <span className="rounded-full bg-primary/10 px-3 py-1 text-xs">
                  {b.status === 'solicitado' ? (b.pagamentoOnlineObrigatorio?'Aguardando pagamento':'Aguardando confirmação') : b.status==='confirmado'?'Agendado':b.status}
                </span>
              </div>
              <p className="mt-2 text-sm">{b.status==='solicitado'?'Preferência:':'Data agendada:'} {dateLabel(b.confirmedAt||b.desiredAt)}</p>
              {!!b.gravataPrecoCentavos && <p className="mt-2 text-sm">Gravata personalizada · {preco(b.gravataPrecoCentavos)}</p>}
              {b.confirmedAt && (
                <p className="text-sm font-semibold text-green-700">
                  Confirmado para {dateLabel(b.confirmedAt)}
                </p>
              )}
              {(b.pagamentoOnlineObrigatorio||!!b.gravataPrecoCentavos)&&<div className="my-3 rounded-lg border bg-muted/30 p-3 space-y-2 text-sm">
                {b.gravataNome&&<p className="break-words">Nome na gravata: {b.gravataNome}</p>}
                 {b.gravataFoto&&<img src={b.gravataFoto} alt="Foto para personalização da gravata" className="size-24 rounded border object-contain"/>}
                 {b.gravataIdeia&&<p className="break-words">Sua ideia: {b.gravataIdeia}</p>}
                {b.servicoPrecoCentavos!=null&&<p className="font-semibold">Total do agendamento: {preco(b.servicoPrecoCentavos+(b.gravataPrecoCentavos||0))}</p>}
                {b.sinalCentavos!=null&&<p>Sinal: {preco(b.sinalCentavos)} · Saldo na comanda: {preco((b.servicoPrecoCentavos||0)+(b.gravataPrecoCentavos||0)-b.sinalCentavos)}</p>}
                {!!b.gravataPrecoCentavos&&<p className="text-xs text-muted-foreground">{b.pagamentoVenda?.status==='concluida'&&b.pagamentoVenda.mercadoPagoStatus==='approved'?(b.sinalCentavos!=null?'Sinal recebido. Consulte o saldo da comanda.':'Pagamento confirmado. A gravata será colocada no pet ao finalizar o banho.'):'Personalização aguardando pagamento integral.'}</p>}
                {['solicitado','confirmado'].includes(b.status)&&b.servicoPrecoCentavos!=null&&b.servicoPrecoCentavos>0&&(!b.pagamentoVenda||b.pagamentoVenda.status==='pendente')&&<Button size="sm" disabled={busy} onClick={async()=>{setBusy(true);try{const v=await portalRequest<{id:string;total:number;status:string}>('/api/cliente/solicitacoes-agendamento/pagamento',{method:'POST',body:JSON.stringify({id:b.id})});if(v.status==='pendente')setPagamento(v);await load()}catch(e){toast.error(e instanceof Error?e.message:'Não foi possível abrir pagamento.')}finally{setBusy(false)}}}>{b.sinalCentavos!=null?'Pagar sinal de 50%':b.gravataPrecoCentavos?'Pagar serviço e gravata':'Pagar valor integral'}</Button>}
              </div>}
              {b.reply && (
                <p className="mt-2 break-words text-sm">Resposta da loja: {b.reply}</p>
              )}
              {(b.status === 'solicitado' || (b.status === 'confirmado' && new Date(b.confirmedAt||b.desiredAt)>new Date())) && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={async () => {
                    if (!window.confirm('Deseja cancelar o agendamento ou solicitar o cancelamento à loja?')) return
                    setBusy(true)
                    try {
                      const result = await portalRequest<{ok:boolean;manual?:boolean}>(
                        '/api/cliente/solicitacoes-agendamento?id=' +
                          encodeURIComponent(b.id),
                        { method: 'DELETE' },
                      )
                      await load()
                      window.location.assign(matilhaWhatsAppUrl((result.manual ? 'Olá! Solicito o cancelamento do agendamento' : 'Olá! Cancelei meu agendamento') + ' de '+b.petName+' ('+b.service+') em '+dateLabel(b.confirmedAt||b.desiredAt)+'. Referência: '+b.id))
                    } catch (error) {
                      toast.error((error as Error).message)
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  Cancelar agendamento
                </Button>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
