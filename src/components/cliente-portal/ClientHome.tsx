'use client'

import { useEffect, useState } from 'react'
import {
  CalendarClock,
  ShoppingBag,
  Dog,
  Clock,
  Package,
  TrendingUp,
  ChevronRight,
  Sparkles,
  Heart,
  PawPrint,
  ArrowRight,
  Droplets,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { SkeletonLoader } from '@/components/ui/SkeletonLoader'
import { format, parseISO, isToday, isTomorrow } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface PetInfo {
  id: string
  nome: string
  especie: string
  raca?: string | null
  fotoUrl?: string | null
  ultimoProcesso?: {
    status: string
    servico: string
    createdAt: string
  } | null
}

interface AgendamentoInfo {
  id: string
  servico: string
  dataHora: string
  status: string
  pet: { nome: string; especie: string; fotoUrl?: string | null }
}

interface CompraInfo {
  id: string
  total: number
  status: string
  createdAt: string
  itens: Array<{ quantidade: number; nome: string; imageUrl?: string | null }>
}

interface ProdutoDestaque {
  id: string
  nome: string
  preco: number
  precoPromo?: number | null
  imageUrl?: string | null
  categoria: string
}

interface MeuPlanoInfo {
  id: string
  titulo: string
  descricao: string
  petNome: string
  total: number
  utilizadas: number
  restantes: number
  disponiveis: number
  situacao: 'ativo' | 'esgotado' | 'vencido' | 'cancelado' | 'pendente'
  expiresAt: string | null
  cancelAtPeriodEnd: boolean
}

interface DashboardData {
  avisos?: { id:string; text:string; sentAt:string|null }[]
  zettaLinked?: boolean
  cliente: { numeroCliente?: number | null; nome: string; telefone: string; email: string | null; cep?: string | null }
  stats: {
    totalPets: number
    totalAgendamentos: number
    totalCompras: number
    totalGasto: number
    processosAtivos: number
  }
  pets: PetInfo[]
  proximosAgendamentos: AgendamentoInfo[]
  ultimasCompras: CompraInfo[]
  produtosDestaque: ProdutoDestaque[]
  meusPlanos?: MeuPlanoInfo[]
}

const ESPECIE_ICONE: Record<string, string> = {
  cachorro: '🐕',
  gato: '🐱',
  coelho: '🐰',
  ave: '🦜',
  calopsita: '🦜',
  roedor: '🐹',
}

const STATUS_PROCESSO: Record<string, { label: string; cor: string }> = {
  novo: { label: 'Na fila', cor: 'bg-amber-100 text-amber-700' },
  em_andamento: { label: 'Em atendimento', cor: 'bg-cyan-100 text-cyan-700' },
  finalizado: { label: 'Pronto!', cor: 'bg-green-100 text-green-700' },
}

function ProductThumb({
  src,
  alt,
  className,
  iconClassName = 'size-5',
}: {
  src?: string | null
  alt: string
  className: string
  iconClassName?: string
}) {
  const [failed, setFailed] = useState(false)

  if (!src || failed) {
    return <Package className={`${iconClassName} text-muted-foreground/40`} aria-hidden />
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={className}
      onError={() => setFailed(true)}
    />
  )
}

interface ClientHomeProps {
  onIrParaLoja: () => void
  onIrParaAgendamentos: () => void
  onIrParaPets: () => void
  onIrParaCompras: () => void
}

export function ClientHome({
  onIrParaLoja,
  onIrParaAgendamentos,
  onIrParaPets,
  onIrParaCompras,
}: ClientHomeProps) {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let cancelado = false
    async function carregar() {
      try {
        const res = await fetch('/api/cliente/dashboard', { credentials: 'same-origin' })
        if (res.ok && !cancelado) {
          setData(await res.json())
        }
      } catch (e) {
        console.error('ClientHome erro:', e)
      } finally {
        if (!cancelado) setLoading(false)
      }
    }
    carregar()
    return () => {
      cancelado = true
    }
  }, [retry])

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-32 rounded-2xl bg-muted animate-pulse" />
        <SkeletonLoader type="cards" count={4} />
        <SkeletonLoader type="list" count={3} />
      </div>
    )
  }

  if (!data) {
    return <Card><CardContent className="py-8 text-center space-y-4">
      <Heart className="size-8 text-primary mx-auto" />
      <h1 className="text-xl font-semibold">Não conseguimos carregar sua página</h1>
      <p className="text-sm text-muted-foreground">Tente novamente para ver seus pets e agendamentos.</p>
      <Button onClick={() => { setLoading(true); setRetry(value => value + 1) }}>Tentar novamente</Button>
    </CardContent></Card>
  }

  const nome = data.cliente.nome?.split(' ')[0] || 'Cliente'
  const primeiroPet = data.pets[0]
  const proximoAgendamento = data.proximosAgendamentos[0]
  const nomesPets = data.pets.slice(0, 2).map(pet => pet.nome).join(' e ')

  function formatarDataHora(dataStr: string) {
    const d = parseISO(dataStr)
    if (isToday(d)) return `Hoje às ${format(d, 'HH:mm', { locale: ptBR })}`
    if (isTomorrow(d)) return `Amanhã às ${format(d, 'HH:mm', { locale: ptBR })}`
    return format(d, "dd 'de' MMMM 'às' HH:mm", { locale: ptBR })
  }

  const cuidado = data.stats.processosAtivos > 0
    ? { title: 'Tem cuidado acontecendo por aqui.', description: 'Há atendimento em aberto para sua matilha. Veja os detalhes e a etapa de cada pet.', action: 'Acompanhar meus pets', onClick: onIrParaPets }
    : proximoAgendamento
      ? { title: `O próximo encontro de ${proximoAgendamento.pet.nome}`, description: `${formatarDataHora(proximoAgendamento.dataHora)} · ${proximoAgendamento.servico.replace(/_/g, ' ')}. Confira os detalhes na sua agenda.`, action: 'Ver meu agendamento', onClick: onIrParaAgendamentos }
      : primeiroPet
        ? { title: 'Que tal reservar um momento de cuidado?', description: `Veja a agenda para organizar o próximo atendimento de ${data.pets.length === 1 ? primeiroPet.nome : 'sua matilha'}.`, action: 'Planejar próximo cuidado', onClick: onIrParaAgendamentos }
        : { title: 'Cada amizade tem uma história. Vamos conhecer a sua?', description: data.zettaLinked ? 'Os pets do seu cadastro na loja aparecem no portal. Se algum estiver faltando, nossa equipe ajuda você.' : 'Comece pelo perfil do seu pet para reunir os cuidados e os próximos atendimentos em um só lugar.', action: 'Conhecer o espaço dos pets', onClick: onIrParaPets }

  return (
    <div className="space-y-6">
      {/* ===== BANNER DE BOAS-VINDAS ===== */}
      <div className="client-welcome relative overflow-hidden rounded-2xl text-white p-6 sm:p-9">
        <div className="absolute top-0 right-0 -mt-8 -mr-8 size-48 rounded-full bg-orange-500/20 blur-3xl" />
        <div className="absolute bottom-0 left-0 -mb-8 -ml-8 size-40 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="size-5 text-orange-300" />
            <span className="text-sm text-white/80">Seu cantinho na Matilha Prado</span>
          </div>
          <h1 className="break-words text-3xl sm:text-4xl font-bold tracking-tight mb-3">Que bom ter você aqui, {nome}!</h1>
          {data.cliente.numeroCliente != null && <p className="mb-3 text-sm font-medium text-white/90">Seu número de cliente: MP-{String(data.cliente.numeroCliente).padStart(6, '0')}</p>}
          <p className="text-white/80 text-sm sm:text-base max-w-lg">
            {primeiroPet ? `${nomesPets}${data.pets.length > 2 ? ' e toda a sua matilha' : ''}: cada cuidado faz parte de uma história. Acompanhe a de vocês por aqui.` : 'Um espaço para os pequenos cuidados e os grandes momentos com seu melhor amigo.'}
          </p>
          {data.pets.length > 0 && <div className="mt-4 flex flex-wrap gap-2" aria-label="Sua matilha">
            {data.pets.slice(0, 3).map(pet => <button key={pet.id} type="button" onClick={onIrParaPets} aria-label={`Ver meus pets, incluindo ${pet.nome}`} className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-2 text-sm hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><span aria-hidden="true">{pet.fotoUrl ? <img src={pet.fotoUrl} alt={'Foto de '+pet.nome} width={40} height={40} className="size-10 rounded-lg object-cover"/> : ESPECIE_ICONE[pet.especie] || '🐾'}</span><span className="truncate">{pet.nome}</span></button>)}
            {data.pets.length > 3 && <button type="button" onClick={onIrParaPets} className="min-h-11 rounded-full border border-white/20 px-3 text-sm hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white">Ver toda a matilha</button>}
          </div>}

          {/* Stats inline */}
          <div className="flex flex-wrap gap-4 mt-6">
            <div className="flex items-center gap-2">
              <Dog className="size-5 text-orange-300" />
              <span className="text-2xl font-bold">{data.stats.totalPets}</span>
              <span className="text-xs text-white/70">pets</span>
            </div>
            <div className="w-px bg-white/20" />
            <div className="flex items-center gap-2">
              <CalendarClock className="size-5 text-cyan-300" />
              <span className="text-2xl font-bold">{data.stats.totalAgendamentos}</span>
              <span className="text-xs text-white/70">agendamentos</span>
            </div>
            <div className="w-px bg-white/20" />
            <div className="flex items-center gap-2">
              <ShoppingBag className="size-5 text-green-300" />
              <span className="text-2xl font-bold">{data.stats.totalCompras}</span>
              <span className="text-xs text-white/70">compras</span>
            </div>
          </div>
        </div>
      </div>

      {!!data.avisos?.length && <section className="rounded-2xl border bg-card p-4" aria-label="Notificações"><h2 className="font-bold">Notificações</h2><ul className="mt-2 grid gap-2 text-sm">{data.avisos.map(a=><li key={a.id}>{a.text}</li>)}</ul></section>}
      <section aria-labelledby="proximo-cuidado" className="flex flex-col gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-card text-primary"><PawPrint className="size-5" aria-hidden="true" /></div>
          <div className="min-w-0"><p className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary">O próximo cuidado</p><h2 id="proximo-cuidado" className="break-words text-base font-semibold">{cuidado.title}</h2><p className="mt-1 break-words text-sm leading-6 text-muted-foreground">{cuidado.description}</p></div>
        </div>
        <Button type="button" onClick={cuidado.onClick} className="h-auto min-h-12 shrink-0 whitespace-normal rounded-xl px-4 py-3 text-center sm:max-w-56">{cuidado.action}<ArrowRight className="size-4 shrink-0" aria-hidden="true" /></Button>
      </section>

      {/* Planos contratados: exibir somente pacotes com pagamento já confirmado. */}
      {!!data.meusPlanos?.length && (
        <section aria-labelledby="meus-planos" className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="meus-planos" className="flex items-center gap-2 text-base font-semibold">
              <Droplets className="size-5 text-primary" aria-hidden="true" />
              Meus planos de banho e cuidados
            </h2>
            <Button type="button" variant="outline" size="sm" onClick={onIrParaPets}>
              Ver detalhes <ChevronRight className="ml-1 size-3.5" aria-hidden="true" />
            </Button>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {data.meusPlanos.map((plano) => (
              <div key={plano.id} className="space-y-3 rounded-xl border bg-background p-3 sm:p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{plano.titulo}</p>
                    <p className="text-xs text-muted-foreground">Pet: {plano.petNome}</p>
                    {plano.descricao && <p className="mt-1 text-xs text-muted-foreground">{plano.descricao}</p>}
                  </div>
                  <Badge variant="outline" className="shrink-0">
                    {{ ativo: 'Ativo', esgotado: 'Concluído', vencido: 'Vencido', cancelado: 'Cancelado', pendente: 'Pendente' }[plano.situacao]}
                  </Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-muted/60 p-2">
                    <p className="text-xl font-bold">{plano.total}</p>
                    <p className="text-[11px] text-muted-foreground">Contratadas</p>
                  </div>
                  <div className="rounded-lg bg-muted/60 p-2">
                    <p className="text-xl font-bold">{plano.utilizadas}</p>
                    <p className="text-[11px] text-muted-foreground">Realizadas</p>
                  </div>
                  <div className="rounded-lg bg-primary/10 p-2">
                    <p className="text-xl font-bold text-primary">{plano.disponiveis}</p>
                    <p className="text-[11px] text-muted-foreground">Disponíveis</p>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted" role="progressbar"
                  aria-label={'Sessões realizadas de ' + plano.titulo} aria-valuemin={0}
                  aria-valuemax={plano.total} aria-valuenow={plano.utilizadas}>
                  <div className="h-full rounded-full bg-primary" style={{ width: (plano.total ? plano.utilizadas / plano.total * 100 : 0) + '%' }} />
                </div>
                <p className="text-xs text-muted-foreground">
                  {plano.situacao === 'ativo'
                    ? `Faltam ${plano.restantes} atendimento(s) para completar este plano.`
                    : plano.situacao === 'vencido' || plano.situacao === 'cancelado'
                      ? `${plano.restantes} sessão(ões) não utilizada(s), mas o plano não está mais disponível.`
                      : 'Todas as sessões deste plano foram utilizadas.'}
                  {plano.expiresAt && (
                    <> · Validade: {new Date(plano.expiresAt).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</>
                  )}
                  {plano.cancelAtPeriodEnd && plano.situacao === 'ativo' && ' · Sem renovação automática'}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ===== ATALHOS RÁPIDOS ===== */}
      <div className="stagger-grid grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Button
          variant="outline"
          className="h-auto min-h-24 flex-col sm:flex-row gap-3 p-5 card-hover bg-card"
          onClick={onIrParaAgendamentos}
        >
          <CalendarClock className="size-6 text-primary" />
          <span className="text-sm font-medium">Agendar</span>
        </Button>
        <Button
          variant="outline"
          className="h-auto min-h-24 flex-col sm:flex-row gap-3 p-5 card-hover bg-card"
          onClick={onIrParaLoja}
        >
          <ShoppingBag className="size-6 text-primary" />
          <span className="text-sm font-medium">Comprar</span>
        </Button>
        <Button
          variant="outline"
          className="h-auto min-h-24 flex-col sm:flex-row gap-3 p-5 card-hover bg-card"
          onClick={onIrParaPets}
        >
          <Dog className="size-6 text-primary" />
          <span className="text-sm font-medium">Meus Pets</span>
        </Button>
        <Button
          variant="outline"
          className="h-auto min-h-24 flex-col sm:flex-row gap-3 p-5 card-hover bg-card"
          onClick={onIrParaCompras}
        >
          <Package className="size-6 text-primary" />
          <span className="text-sm font-medium">Minhas Compras</span>
        </Button>
      </div>

      {/* ===== GRID 2 COLUNAS ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ===== PRÓXIMOS AGENDAMENTOS ===== */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarClock className="size-4 text-primary" />
              Próximos Agendamentos
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={onIrParaAgendamentos} className="h-7 text-xs">
              Ver todos <ChevronRight className="size-3" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.proximosAgendamentos.length === 0 ? (
              <div className="text-center py-8">
                <CalendarClock className="size-10 mx-auto mb-2 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground">Nenhum agendamento próximo</p>
                <Button size="sm" className="mt-3 btn-brand" onClick={onIrParaAgendamentos}>
                  Agendar agora
                </Button>
              </div>
            ) : (
              data.proximosAgendamentos.map((ag) => (
                <div
                  key={ag.id}
                  className="flex items-center gap-3 p-3 rounded-lg border bg-card hover:border-primary/30 transition-colors"
                >
                  <div className="size-10 rounded-lg bg-muted flex items-center justify-center text-xl shrink-0">
                    {ESPECIE_ICONE[ag.pet.especie] || '🐾'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{ag.pet.nome}</p>
                    <p className="text-xs text-muted-foreground capitalize">{ag.servico.replace(/_/g, ' ')}</p>
                    <p className="text-xs text-primary mt-0.5">{formatarDataHora(ag.dataHora)}</p>
                  </div>
                  <Badge
                    variant="secondary"
                    className={
                      ag.status === 'confirmado'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-blue-100 text-blue-700'
                    }
                  >
                    {ag.status === 'confirmado' ? 'Confirmado' : 'Agendado'}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* ===== STATUS DOS PETS ===== */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Dog className="size-4 text-primary" />
              Status dos Meus Pets
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={onIrParaPets} className="h-7 text-xs">
              Ver todos <ChevronRight className="size-3" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.pets.length === 0 ? (
              <div className="text-center py-8">
                <Dog className="size-10 mx-auto mb-2 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground">Seu companheiro merece um espaço só dele.</p>
                <Button size="sm" className="mt-3 btn-brand" onClick={onIrParaPets}>
                  {data.zettaLinked ? 'Consultar meus pets' : 'Cadastrar meu pet'}
                </Button>
              </div>
            ) : (
              data.pets.map((pet) => {
                const proc = pet.ultimoProcesso
                const statusInfo = proc ? STATUS_PROCESSO[proc.status] : null
                return (
                  <div
                    key={pet.id}
                    className="flex items-center gap-3 p-3 rounded-lg border bg-card hover:border-primary/30 transition-colors"
                  >
                    <div className="size-10 rounded-lg bg-muted flex items-center justify-center text-xl shrink-0">
                      {ESPECIE_ICONE[pet.especie] || '🐾'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">{pet.nome}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {pet.raca || pet.especie}
                      </p>
                      {proc && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {proc.servico.replace(/_/g, ' ')} •{' '}
                          {format(parseISO(proc.createdAt), "dd/MM", { locale: ptBR })}
                        </p>
                      )}
                    </div>
                    {statusInfo ? (
                      <Badge className={statusInfo.cor}>{statusInfo.label}</Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">
                        Sem atendimentos
                      </Badge>
                    )}
                  </div>
                )
              })
            )}
            {data.stats.processosAtivos > 0 && (
              <div className="flex items-center gap-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                <Clock className="size-3.5" />
                {data.stats.processosAtivos} pet(s) em atendimento agora!
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ===== ÚLTIMAS COMPRAS + PRODUTOS EM DESTAQUE ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Últimas compras */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ShoppingBag className="size-4 text-primary" />
              Últimas Compras
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={onIrParaCompras} className="h-7 text-xs">
              Ver todas <ChevronRight className="size-3" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.ultimasCompras.length === 0 ? (
              <div className="text-center py-8">
                <ShoppingBag className="size-10 mx-auto mb-2 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground">Nenhuma compra ainda</p>
                <Button size="sm" className="mt-3 btn-brand" onClick={onIrParaLoja}>
                  Ir às compras
                </Button>
              </div>
            ) : (
              data.ultimasCompras.map((compra) => (
                <div key={compra.id} className="flex items-center gap-3 p-3 rounded-lg border">
                  <div className="size-10 rounded-lg bg-muted flex items-center justify-center shrink-0 text-lg">
                    <ProductThumb
                      src={compra.itens[0]?.imageUrl}
                      alt={compra.itens[0]?.nome || 'Produto'}
                      className="size-10 rounded-lg object-contain p-1"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold">
                      R$ {compra.total.toFixed(2).replace('.', ',')}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {compra.itens.length > 1
                        ? `${compra.itens[0].nome} +${compra.itens.length - 1} item(s)`
                        : compra.itens[0]?.nome || 'Compra'}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {format(parseISO(compra.createdAt), "dd/MM/yyyy", { locale: ptBR })}
                    </p>
                  </div>
                  <Badge
                    variant="secondary"
                    className={
                      compra.status === 'concluida'
                        ? 'bg-green-100 text-green-700'
                        : compra.status === 'enviada'
                        ? 'bg-purple-100 text-purple-700'
                        : 'bg-blue-100 text-blue-700'
                    }
                  >
                    {compra.status}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Produtos em destaque */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Sparkles className="size-4 text-primary" />
              Produtos em Destaque
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={onIrParaLoja} className="h-7 text-xs">
              Ver loja <ChevronRight className="size-3" />
            </Button>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3">
              {data.produtosDestaque.map((p) => (
                <button
                  key={p.id}
                  onClick={onIrParaLoja}
                  className="flex flex-col gap-1 p-2 rounded-lg border text-left hover:border-primary/40 hover:shadow-md transition-all"
                >
                  <div className="aspect-square overflow-hidden rounded-md bg-muted flex items-center justify-center">
                    <ProductThumb
                      src={p.imageUrl}
                      alt={p.nome}
                      className="h-full w-full object-contain p-2"
                      iconClassName="size-10"
                    />
                  </div>
                  <p className="text-xs font-medium line-clamp-1">{p.nome}</p>
                  <div className="flex items-baseline gap-1">
                    {p.precoPromo ? (
                      <>
                        <span className="text-sm font-bold text-green-700">
                          R$ {p.precoPromo.toFixed(2).replace('.', ',')}
                        </span>
                        <span className="text-[10px] text-muted-foreground line-through">
                          R$ {p.preco.toFixed(2).replace('.', ',')}
                        </span>
                      </>
                    ) : (
                      <span className="text-sm font-bold">
                        R$ {p.preco.toFixed(2).replace('.', ',')}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ===== FOOTER INFO ===== */}
      <Card className="bg-gradient-to-br from-orange-50 to-pink-50 border-orange-200">
        <CardContent className="p-4 flex items-center gap-3">
          <Heart className="size-6 text-primary shrink-0" />
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">Matilha Prado</span> — Uma família
            cuidando da sua família. 🐾
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
