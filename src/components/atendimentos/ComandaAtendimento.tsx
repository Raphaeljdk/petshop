'use client'
import { useCallback,useEffect,useRef,useState } from 'react'
import { ShoppingBag,RefreshCw,CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { portalRequest } from '@/components/cliente-portal/ExperienceProvider'
import { PagamentoCheckout } from '@/components/cliente-portal/PagamentoCheckout'
import { toast } from 'sonner'

type Sale={posPago?:boolean;posElegivel?:boolean;id:string;total:number;status:string;mercadoPagoStatus?:string|null;mercadoPagoPaymentUrl?:string|null;statusEntrega?:string|null;itens?:Array<{quantidade:number;precoUnit:number;produto:{nome:string}}>}
type Extra={id:string;nome:string;precoCentavos:number;duracaoMinutos:number;motivo:string|null;status:string;venda:Sale|null;liberado?:boolean;pago?:boolean;pendenteFinanceiro?:boolean}
type Product={id:string;nome:string;preco:number;precoPromo?:number|null;estoque:number}
type Data={resumo?:{operacional:string;financeiro:string;totalCentavos:number;pagoCentavos:number;saldoCentavos:number|null;conciliacaoNecessaria:boolean};clienteNome?:string;abertaEm?:string;responsavel?:string|null;historico?:Array<{id:string;acao:string;detalhe:string|null;createdAt:string}>;sinalCentavos?:number|null;sinalPago?:boolean;saldoCentavos?:number|null;servicosPendentes?:Array<{chave:string;nome:string}>;gravata?:{nome?:string|null;foto?:string|null;ideia?:string|null;pago:boolean;precoCentavos:number}|null;fechadaEm?:string|null;pendencias?:string[];principalVenda?:Sale|null;principalPago?:boolean;bookingRequestId?:string|null;solicitacoes?:Array<{id:string;service:string;confirmedAt:string|null;gravataPrecoCentavos:number;gravataFoto:string|null}>;processo:{id:string;servico:string;status:string;valorServico:number;petNome:string};aberto:boolean;permiteSolicitar?:boolean;extras:Extra[];vendas:Sale[];servicos:Array<{chave:string;nome:string;precoCentavos:number;duracaoMinutos:number}>}
const brl=(n:number)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const statusLabel:Record<string,string>={aguardando_tutor:'Aguardando tutor',aguardando_equipe:'Aguardando equipe',autorizado:'Autorizado',recusado:'Recusado',realizado:'Realizado',concluida:'Pagamento registrado',pendente:'Aguardando pagamento',cancelada:'Cancelada'}
const label=(s:string)=>statusLabel[s]||s
export function ComandaAtendimento({processoId,equipe=false}:{processoId:string;equipe?:boolean}){
 const [pos,setPos]=useState(false)
 const [posForm,setPosForm]=useState({referencia:'',metodo:'credito',valor:''})
 const [pix,setPix]=useState<{vendaId:string;link?:string;codigo?:string}|null>(null)
 const [grupo,setGrupo]=useState<string[]>([])
 const [data,setData]=useState<Data|null>(null)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const [servico,setServico]=useState('')
 const [minutos,setMinutos]=useState('')
 const [booking,setBooking]=useState('')
 const [motivo,setMotivo]=useState('')
 const [produtos,setProdutos]=useState<Product[]>([])
 const [busca,setBusca]=useState('')
 const [produto,setProduto]=useState('')
 const [quantidade,setQuantidade]=useState(1)
 const [pagamento,setPagamento]=useState<Sale|null>(null)
 const compraKey=useRef<string|null>(null)
 const url='/api/comandas/'+encodeURIComponent(processoId)
 const load=useCallback(async()=>{try{setData(await portalRequest<Data>(url));setError('')}catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar a comanda.')}},[url])
 useEffect(()=>{setData(null);setPagamento(null);setServico('');setProduto('');compraKey.current=null;void load();const timer=setInterval(()=>{if(document.visibilityState==='visible')void load()},15000);return()=>clearInterval(timer)},[load])
 useEffect(()=>{if(!data?.aberto)return;let live=true;portalRequest<Product[]>('/api/cliente/produtos').then(p=>{if(live)setProdutos(p.filter(x=>x.estoque>0))}).catch(()=>{});return()=>{live=false}},[equipe,data?.aberto])
 async function agir(body:Record<string,unknown>,abrirCheckout=false){
  if(busy)return
  setBusy(true)
  try{const r=await portalRequest<{venda?:Sale;encerrada?:boolean;pendencias?:string[]}>(url,{method:'POST',body:JSON.stringify(body)});if((!equipe||abrirCheckout)&&r.venda&&r.venda.status==='pendente')setPagamento(r.venda);setGrupo([]);setServico('');setMotivo('');await load();if(body.action==='registrar-pos'){setPos(false);setPosForm({referencia:'',metodo:'credito',valor:''});toast.success(r.encerrada?'Pagamento POS registrado e comanda encerrada.':'Pagamento POS registrado. Confira as pendências restantes.')}else toast.success('Comanda atualizada.')}
  catch(e){toast.error(e instanceof Error?e.message:'Operação não concluída.')}
  finally{setBusy(false)}
 }
 async function comprar(){
  if(busy||!produto||!Number.isInteger(quantidade)||quantidade<1)return
  setBusy(true)
  try{
   const key=compraKey.current??crypto.randomUUID();compraKey.current=key
   const venda=await portalRequest<Sale>('/api/cliente/carrinho',{method:'POST',body:JSON.stringify({itens:[{produtoId:produto,quantidade}],tipoEntrega:'retirada',comandaProcessoId:processoId,comandaCompraKey:key})})
   compraKey.current=null;setProduto('');setQuantidade(1);if(venda.status==='pendente'&&!equipe)setPagamento(venda);await load()
   toast.success(equipe?'Produto incluído. O tutor pode pagar no portal.':'Compra registrada na comanda. Confirme o pagamento.')
  }catch(e){toast.error(e instanceof Error?e.message:'Compra não concluída.');await load()}
  finally{setBusy(false)}
 }
 async function gerarPix(v:Sale){
  if(busy||!window.confirm('Gerar uma cobrança PIX de '+brl(v.total)+' para este tutor?'))return
  setBusy(true)
  try{
   const r=await portalRequest<{initPoint?:string;pixCopiaECola?:string;simulado?:boolean}>('/api/pagamento/criar',{method:'POST',body:JSON.stringify({vendaId:v.id,metodo:'pix'})})
   if(r.simulado)throw Error('PIX simulado não é aceito.')
   const link=r.initPoint&&new URL(r.initPoint).protocol==='https:'?r.initPoint:undefined
   setPix({vendaId:v.id,link,codigo:r.pixCopiaECola})
   await load()
   toast.success('PIX gerado. Aguarde a aprovação do Mercado Pago.')
  }catch(e){toast.error(e instanceof Error?e.message:'Não foi possível gerar o PIX.');await load()}
  finally{setBusy(false)}
 }
 const selecionado=produtos.find(p=>p.id===produto)
 if(!data)return <div className="rounded-lg border p-3 text-sm">{error||'Carregando comanda...'}{error&&<Button size="sm" variant="outline" onClick={()=>void load()}>Tentar novamente</Button>}</div>
 const posVendas=[data.principalVenda,...data.extras.map(x=>x.venda),...data.vendas].filter((v):v is Sale=>!!v&&v.posElegivel===true).filter((v,i,a)=>a.findIndex(x=>x.id===v.id)===i)
 const posTotal=posVendas.reduce((n,v)=>n+Math.round(v.total*100),0)
 const posValor=Math.round(Number(posForm.valor.replace(',','.'))*100)
 return <section className="space-y-4 rounded-xl border bg-card p-4" aria-label="Comanda do atendimento">
  {data.resumo&&<div className="space-y-3 rounded-xl border bg-muted/30 p-4">
   <p className="font-semibold">{data.clienteNome} · {data.processo.petNome}</p>
   <div className="flex flex-wrap gap-2"><Badge variant="outline">Operacional: {data.resumo.operacional}</Badge><Badge className={data.resumo.financeiro==='Paga integralmente'?'bg-emerald-100 text-emerald-900':data.resumo.financeiro==='Parcialmente paga'?'bg-amber-100 text-amber-900':'bg-rose-100 text-rose-900'}>Financeiro: {data.resumo.financeiro}</Badge></div>
   <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{[['Total',data.resumo.totalCentavos],['Pago confirmado',data.resumo.pagoCentavos],['Saldo restante',data.resumo.saldoCentavos]].map(([label,value])=><div key={String(label)}><p className="text-xs text-muted-foreground">{label}</p><p className="text-lg font-bold">{typeof value==='number'?brl(value/100):'A conciliar'}</p></div>)}</div>
   <p className="text-xs text-muted-foreground">{data.abertaEm&&'Abertura: '+new Date(data.abertaEm).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})} · Responsável: {data.responsavel||'Não informado'}</p>
   <p className="text-xs text-muted-foreground">Taxas e valores estornados: dependem de conciliação com o provedor. Fechamento operacional e pagamento são informações independentes.</p>
   {data.resumo.conciliacaoNecessaria&&<p role="alert" className="text-sm text-amber-800">Esta comanda exige conciliação financeira antes de uma nova cobrança.</p>}
   {!!data.historico?.length&&<details><summary className="cursor-pointer text-sm">Histórico do agendamento</summary><ul className="mt-2 space-y-2 text-xs">{data.historico.map(e=><li key={e.id}>{new Date(e.createdAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})} · {e.acao} · {e.detalhe}</li>)}</ul></details>}
  </div>}

  <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-base font-bold">Comanda de {data.processo.petNome}</h3><p className="text-xs text-muted-foreground">Atendimento {processoId.slice(-8).toUpperCase()}</p></div><Badge variant={data.aberto?'default':'secondary'}>{data.aberto?'Em atendimento':data.permiteSolicitar?'Em avaliação inicial':'Encerrado'}</Badge><Button size="sm" variant="outline" onClick={()=>void load()}><RefreshCw className="mr-1 size-4"/>Atualizar</Button></div>
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  <div className="flex justify-between rounded-lg bg-muted/50 p-3 text-sm"><div><b>{data.processo.servico}</b><p className="text-xs text-muted-foreground">{data.principalPago?'Serviço original · pagamento confirmado':'Serviço original · pagamento não conciliado na comanda'}</p></div><b>{brl(data.processo.valorServico)}</b></div>
  {equipe&&data.permiteSolicitar&&!data.bookingRequestId&&!!data.solicitacoes?.length&&<div className="rounded-lg border p-3 space-y-2"><p className="text-sm font-medium">Vincular agendamento confirmado</p><select aria-label="Agendamento confirmado" className="h-10 w-full rounded-md border bg-background px-2 text-sm" value={booking} onChange={e=>setBooking(e.target.value)}><option value="">Selecione o agendamento correspondente</option>{data.solicitacoes.map(b=><option key={b.id} value={b.id}>{b.service} · {b.confirmedAt?new Date(b.confirmedAt).toLocaleString('pt-BR'):'Data não informada'}{b.gravataPrecoCentavos?' · Gravata + R$ 5,00':''}</option>)}</select>{data.solicitacoes.find(b=>b.id===booking)?.gravataFoto&&<img src={data.solicitacoes.find(b=>b.id===booking)!.gravataFoto!} alt="Foto para a gravata" className="size-24 object-contain rounded border"/>}<Button size="sm" disabled={busy||!booking} onClick={()=>{if(window.confirm('Vincular este agendamento ao atendimento? O adicional de gravata, se houver, será importado uma única vez.'))void agir({action:'vincular-agendamento',bookingId:booking})}}>Vincular</Button></div>}
  <div className="rounded-lg border p-3 text-sm space-y-1">
   <p className="font-semibold">Financeiro dos adicionais</p>
   <p>Recebido: {brl(data.extras.filter(x=>x.pago).reduce((n,x)=>n+x.precoCentavos/100,0))}</p>
   <p>Saldo autorizado: {brl(data.extras.filter(x=>x.pendenteFinanceiro).reduce((n,x)=>n+x.precoCentavos/100,0))}</p>
   {data.extras.some(x=>x.status==='aguardando_tutor'||x.status==='aguardando_equipe')&&<p className="text-xs text-muted-foreground">Há serviços aguardando autorização. Ainda não incluídos no saldo.</p>}
   {equipe&&<Button type="button" size="sm" variant="outline" onClick={async()=>{try{await navigator.clipboard.writeText(window.location.origin+'/#agendamentos');toast.success('Link do portal copiado. O tutor deve entrar na própria conta para pagar.')}catch{toast.error('Não foi possível copiar o link.')}}}>Copiar link do portal para pagamento</Button>}
  </div>
  <div className="rounded-lg border p-3 space-y-2 text-sm">
   <p className="font-semibold">Fechamento financeiro</p>{data.sinalCentavos!=null&&<p>Sinal: {brl(data.sinalCentavos/100)} · {data.sinalPago?'Recebido':'Pendente'} · Saldo: {brl(data.principalPago?0:(data.saldoCentavos||0)/100)}</p>}
   {data.fechadaEm?<p className="text-green-700">Comanda encerrada em {new Date(data.fechadaEm).toLocaleString('pt-BR')}.</p>:<>
   {data.pendencias?.map(p=><p key={p} className="text-xs text-amber-700">{p}</p>)}
   {!data.principalPago&&data.principalVenda?.status==='pendente'&&!equipe&&<Button size="sm" onClick={()=>setPagamento(data.principalVenda!)}>Pagar serviço principal</Button>}
   {!data.principalPago&&!data.principalVenda&&equipe&&data.processo.status!=='cancelado'&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>{if(window.confirm('Confirme que não houve pagamento por fora do sistema. Abrir cobrança do serviço principal?'))void agir({action:'cobrar-principal',confirmarSemPagamentoAnterior:true},true)}}>Cobrar serviço principal — PIX ou cartão</Button>}
   {equipe&&!data.principalPago&&data.principalVenda?.status==='pendente'&&<Button size="sm" disabled={busy} onClick={()=>void agir({action:'cobrar-principal',confirmarSemPagamentoAnterior:true},true)}>Pagar serviço principal — PIX ou cartão</Button>}
   {equipe&&!data.principalPago&&!data.principalVenda&&data.processo.status!=='cancelado'&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>{if(window.confirm('Confirma que não houve pagamento anterior? Preparar cobrança presencial sem iniciar pagamento online?'))void agir({action:'cobrar-principal',confirmarSemPagamentoAnterior:true})}}>Preparar cobrança POS</Button>}
   {equipe&&posVendas.length>0&&<div className="rounded-lg border p-3 space-y-2">
    <p className="font-medium">Pagamento presencial (Mercado Pago Point)</p>
    <p className="text-xs text-muted-foreground">Saldo disponível para conciliação presencial: {brl(posTotal/100)}. Não inclui cobranças online já iniciadas.</p>
    <Button type="button" size="sm" variant="outline" onClick={()=>{setPos(!pos);setPosForm(x=>({...x,valor:(posTotal/100).toFixed(2)}))}}>{pos?'Recolher':'Pagar via POS'}</Button>
    {pos&&<div className="space-y-2"><p className="text-xs">Passe o valor na maquininha. Registre somente uma transação efetivamente aprovada.</p>
     <select aria-label="Método POS" className="h-10 w-full rounded-md border bg-background px-2" value={posForm.metodo} onChange={e=>setPosForm(x=>({...x,metodo:e.target.value}))}><option value="credito">Cartão de crédito</option><option value="debito">Cartão de débito</option><option value="pix_pos">PIX na maquininha</option></select>
     <p className="text-sm">Operadora: <strong>Mercado Pago</strong></p>
     <Input aria-label="Número da transação Mercado Pago" placeholder="Número da transação (ID do pagamento)" maxLength={100} value={posForm.referencia} onChange={e=>setPosForm(x=>({...x,referencia:e.target.value}))}/>
     <p className="text-xs text-muted-foreground">Informe o ID completo do pagamento aprovado em Atividades do Mercado Pago. Não use o número de série da maquininha ou o código de autorização do cartão.</p>
     <Input aria-label="Valor aprovado na maquininha" inputMode="decimal" placeholder="Valor aprovado" value={posForm.valor} onChange={e=>setPosForm(x=>({...x,valor:e.target.value}))}/>
     <Button type="button" size="sm" disabled={busy||posValor!==posTotal||posForm.referencia.trim().length<3} onClick={()=>{if(window.confirm('Confirma o recebimento efetivo de '+brl(posTotal/100)+' na maquininha? A comanda será encerrada se não houver outras pendências.'))void agir({action:'registrar-pos',vendaIds:posVendas.map(v=>v.id),referencia:posForm.referencia,metodo:posForm.metodo,totalCentavos:posValor,confirmado:true})}}>Confirmar POS e fechar comanda</Button>
    </div>}
   </div>}
   {equipe&&<Button size="sm" disabled={busy||!data.pendencias||data.pendencias.length>0} onClick={()=>{if(window.confirm('Encerrar financeiramente a comanda?'))void agir({action:'fechar-financeiro'})}}>Encerrar comanda financeira</Button>}
   </>}
   <p className="text-xs text-muted-foreground">O registro de saída do pet é independente da situação financeira.</p>
  </div>
  {data.gravata&&<div className="rounded-lg border p-3 text-sm space-y-1"><b>Gravata personalizada · {brl(data.gravata.precoCentavos/100)}</b>{data.gravata.nome&&<p>Nome: {data.gravata.nome}</p>}{data.gravata.ideia&&<p>Ideia: {data.gravata.ideia}</p>}{data.gravata.foto&&<img className="size-24 object-contain rounded border" alt="Foto para personalização" src={data.gravata.foto}/>}<p className="text-xs">{data.gravata.pago?'Preparar e colocar no pet ao finalizar o banho.':'Aguardando pagamento integral.'}</p></div>}
  <h4 className="font-semibold text-sm">Serviços adicionais</h4>
  {!equipe&&!data.fechadaEm&&grupo.length>=2&&<Button disabled={busy} onClick={()=>{if(window.confirm('Autorizar e pagar os adicionais selecionados por '+brl(data.extras.filter(x=>grupo.includes(x.id)).reduce((a,x)=>a+x.precoCentavos/100,0))+'?'))void agir({action:'pagar-grupo',extraIds:grupo})}}>Autorizar e pagar selecionados ({grupo.length})</Button>}
  {!data.extras.length&&<p className="text-xs text-muted-foreground">Nenhum adicional solicitado.</p>}
  {data.extras.map(x=><div key={x.id} className="rounded-lg border p-3 space-y-2 text-sm">
   {!equipe&&!data.fechadaEm&&!x.venda&&x.precoCentavos>0&&((data.permiteSolicitar&&x.status==='aguardando_tutor')||x.status==='autorizado')&&<label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={grupo.includes(x.id)} disabled={busy} onChange={e=>setGrupo(old=>e.target.checked?[...old,x.id]:old.filter(id=>id!==x.id))}/> Incluir no pagamento agrupado</label>}
   <div className="flex justify-between"><b>{x.nome}</b><b>{brl(x.precoCentavos/100)}</b></div><p className="text-xs">{x.duracaoMinutos>0?x.duracaoMinutos+' min · ':''}{label(x.status)}</p>{x.motivo&&<p className="text-xs text-muted-foreground">{x.motivo}</p>}
   {data.permiteSolicitar&&!equipe&&x.status==='aguardando_tutor'&&<div className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={()=>void agir({action:'responder',extraId:x.id,aceitar:false})}>Recusar</Button><Button size="sm" disabled={busy} onClick={()=>{if(window.confirm('Autorizar '+x.nome+' por '+brl(x.precoCentavos/100)+'?'))void agir({action:'responder',extraId:x.id,aceitar:true})}}>Autorizar e pagar</Button></div>}
   {data.permiteSolicitar&&equipe&&x.status==='aguardando_equipe'&&<div className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={()=>void agir({action:'confirmar-equipe',extraId:x.id,aceitar:false})}>Recusar</Button><Button size="sm" disabled={busy} onClick={()=>{if(window.confirm('Confirma que há tempo e profissional disponível para este serviço?'))void agir({action:'confirmar-equipe',extraId:x.id,aceitar:true})}}>Confirmar disponibilidade</Button></div>}
   {data.aberto&&equipe&&x.status==='autorizado'&&x.liberado&&<Button size="sm" disabled={busy} onClick={()=>{if(window.confirm('Confirma que este serviço liberado foi realizado?'))void agir({action:'realizar',extraId:x.id})}}>Registrar como realizado</Button>}
   {x.pago&&<p className="text-xs text-green-700">{x.venda?.posPago?'Pagamento presencial POS registrado.':'Pagamento aprovado pelo Mercado Pago.'}</p>}
   {x.pendenteFinanceiro&&<p className="text-xs font-medium text-amber-700">Autorizado · aguardando pagamento real. Não realizar o adicional até a aprovação.</p>}
   {x.venda&&!x.pago&&<p className="text-xs">Cobrança: {label(x.venda.status)}</p>}
   {!equipe&&['autorizado','realizado'].includes(x.status)&&x.precoCentavos>0&&(!x.venda||x.venda.status==='pendente')&&<Button size="sm" disabled={busy} onClick={()=>x.venda?setPagamento(x.venda):void agir({action:'cobrar',extraId:x.id})}>Pagar adicional</Button>}
  </div>)}
  {data.permiteSolicitar&&<div className="space-y-2 rounded-lg border p-3"><p className="text-sm font-medium">{equipe?'Sugerir serviço e solicitar aceite':'Solicitar outro serviço'}</p><select aria-label="Serviço adicional" className="h-10 w-full rounded-md border bg-background px-2 text-sm" value={servico} onChange={e=>setServico(e.target.value)}><option value="">Escolha o serviço</option>{equipe&&<option value="desembolo">Desembolo — R$ 2,00/min</option>}{data.servicos.map(s=><option key={s.chave} value={s.chave}>{s.nome} · {brl(s.precoCentavos/100)} · {s.duracaoMinutos} min</option>)}{data.servicosPendentes?.map(s=><option key={s.chave} value={'pendente-'+s.chave} disabled>{s.nome} — preço/duração a confirmar</option>)}</select>{!data.servicos.length&&<p className="text-xs text-amber-700">Nenhum serviço com preço e duração confirmados para esta raça. Confira o cadastro de serviços por porte.</p>}{servico==="desembolo"&&<div><label htmlFor="desembolo-minutos">Minutos de desembolo</label><Input id="desembolo-minutos" type="number" min={1} max={720} step={1} value={minutos} onChange={e=>setMinutos(e.target.value)}/><p>Valor: {brl(Number(minutos||0)*2)}</p></div>}<Input placeholder="Motivo ou observação (opcional)" value={motivo} maxLength={300} onChange={e=>setMotivo(e.target.value)}/><p className="text-xs text-muted-foreground">A equipe confirma o tempo e o profissional antes de realizar o adicional.</p><Button size="sm" disabled={busy||!servico||(servico==="desembolo"&&(!Number.isInteger(Number(minutos))||Number(minutos)<1||Number(minutos)>720))} onClick={()=>{if(!window.confirm(equipe?'Confirma que a equipe tem tempo e profissional para este serviço?':'Solicitar este serviço pelo preço informado?'))return;void agir({action:'solicitar',chave:servico,motivo,...(servico==='desembolo'?{minutos:Number(minutos)}:{})})}}>{equipe?'Enviar para autorização':'Solicitar serviço'}</Button></div>}
  <h4 className="flex items-center gap-2 font-semibold text-sm"><ShoppingBag className="size-4"/>Compras para entregar junto ao pet</h4>
  {!data.vendas.length&&<p className="text-xs text-muted-foreground">Nenhum produto comprado nesta visita.</p>}
  {data.vendas.map(v=><div key={v.id} className="rounded-lg border p-3 text-sm space-y-1"><div className="flex justify-between"><b>{brl(v.total)}</b><Badge variant="outline">{label(v.status)}</Badge></div>{v.itens?.map((i,j)=><p key={j} className="text-xs">{i.quantidade}× {i.produto.nome}</p>)}{v.status==='concluida'&&<p className="text-xs text-green-700"><CheckCircle2 className="inline size-3"/> Separar e entregar junto ao pet.</p>}{!equipe&&v.status==='pendente'&&<Button size="sm" variant="outline" onClick={()=>setPagamento(v)}>Continuar pagamento</Button>}</div>)}
  {data.aberto&&<div className="rounded-lg border p-3 space-y-2"><Input placeholder="Buscar produtos disponíveis" value={busca} onChange={e=>setBusca(e.target.value)}/><select aria-label="Produto da loja" className="h-10 w-full rounded-md border bg-background px-2 text-sm" value={produto} disabled={busy} onChange={e=>{setProduto(e.target.value);compraKey.current=null}}><option value="">Selecione o produto</option>{produtos.filter(p=>!busca||p.nome.toLowerCase().includes(busca.toLowerCase())||p.id===produto).slice(0,100).map(p=><option key={p.id} value={p.id}>{p.nome} · {brl(p.precoPromo??p.preco)}</option>)}</select><Input aria-label="Quantidade" type="number" min={1} max={selecionado?.estoque||1} value={quantidade} disabled={busy} onChange={e=>{setQuantidade(Number(e.target.value));compraKey.current=null}}/>{selecionado&&<p className="text-sm font-semibold">Total estimado: {brl((selecionado.precoPromo??selecionado.preco)*quantidade)}</p>}<Button size="sm" disabled={busy||!selecionado||quantidade<1||quantidade>selecionado.estoque||!Number.isInteger(quantidade)} onClick={()=>void comprar()}>{equipe?'Adicionar à comanda':'Comprar e pagar no site'}</Button></div>}
  {equipe&&!data.fechadaEm&&[data.principalVenda,...data.extras.map(x=>x.venda),...data.vendas].filter((v):v is Sale=>!!v&&v.status==='pendente'&&!v.mercadoPagoPaymentUrl).filter((v,i,a)=>a.findIndex(x=>x.id===v.id)===i).map(v=><Button key={'pix-'+v.id} disabled={busy} size="sm" variant="outline" onClick={()=>void gerarPix(v)}>Gerar PIX · {brl(v.total)}</Button>)}
  {equipe&&pix&&<div className="rounded-lg border p-3 space-y-2 text-sm"><p>PIX aguardando confirmação. Compartilhe com o tutor.</p>{pix.link&&<Button size="sm" variant="outline" onClick={async()=>{try{await navigator.clipboard.writeText(pix.link!);toast.success('Link copiado.')}catch{toast.error('Não foi possível copiar.')}}}>Copiar link PIX</Button>}{pix.codigo&&<Button size="sm" variant="outline" onClick={async()=>{try{await navigator.clipboard.writeText(pix.codigo!);toast.success('Código PIX copiado.')}catch{toast.error('Não foi possível copiar.')}}}>Copiar PIX copia e cola</Button>}</div>}
  {equipe&&[data.principalVenda,...data.extras.map(x=>x.venda),...data.vendas].filter((v):v is Sale=>!!v&&v.status==='pendente'&&!!v.mercadoPagoPaymentUrl).filter((v,i,a)=>a.findIndex(x=>x.id===v.id)===i).map(v=><Button key={v.id} size="sm" variant="outline" onClick={async()=>{try{const u=new URL(v.mercadoPagoPaymentUrl!);if(u.protocol!=='https:')throw Error();await navigator.clipboard.writeText(u.href);toast.success('Link de pagamento copiado.')}catch{toast.error('Link indisponível.')}}}>Copiar link do pagamento · {brl(v.total)}</Button>)}
  {pagamento&&<PagamentoCheckout equipe={equipe} key={pagamento.id} vendaId={pagamento.id} total={pagamento.total} onAprovado={()=>{setPagamento(null);void load()}} onCancelar={()=>{setPagamento(null);void load()}}/>}
 </section>
}
export function MinhasComandas(){
 const [items,setItems]=useState<Array<{id:string}>>([])
 const [falha,setFalha]=useState(false)
 useEffect(()=>{
  let live=true
  const load=()=>portalRequest<{items:Array<{id:string}>}>('/api/comandas').then(r=>{
   if(!live)return
   if(!Array.isArray(r?.items))throw Error('Resposta inválida da comanda.')
   setItems(r.items.filter(p=>typeof p?.id==='string'&&p.id.length>0))
   setFalha(false)
  }).catch(()=>{if(live)setFalha(true)})
  void load()
  const timer=setInterval(()=>{if(document.visibilityState==='visible')void load()},15000)
  return()=>{live=false;clearInterval(timer)}
 },[])
 return <>{falha&&<p role="status" className="rounded-lg border p-3 text-sm text-muted-foreground">Não foi possível consultar suas comandas. Os agendamentos continuam disponíveis.</p>}{items.map(p=><ComandaAtendimento key={p.id} processoId={p.id}/>)}</>
}
