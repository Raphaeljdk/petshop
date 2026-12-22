'use client'

import { precoDaCompra } from '@/lib/regras-balcao'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  CheckCircle2,
  Package,
  ArrowLeft,
  PartyPopper,
  Sparkles,
  TicketPercent,
  Loader2,
  X,
  MessageCircle,
  Search,
  ArrowUpDown,
} from 'lucide-react'
import { trackStoreEvent } from '@/lib/storefront-events'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet'
import { SkeletonLoader } from '@/components/ui/SkeletonLoader'
import { FreteCalculator } from '@/components/cliente-portal/FreteCalculator'
import { PagamentoCheckout } from '@/components/cliente-portal/PagamentoCheckout'
import { toast } from 'sonner'
import type { Produto, TipoEntrega, Venda } from '@/lib/types'
import { matilhaWhatsAppUrl } from '@/lib/matilha-contact'
import { isClothingProduct } from '@/lib/product-variants'
import { getProductBrand, MARCA_PERSONALIZAVEIS, SEM_MARCA } from '@/lib/product-brands'
import { ProductDetailsDialog } from '@/components/products/ProductDetailsDialog'
import { StoreHero } from '@/components/cliente-portal/StoreHero'
import { StorePromoCarousel } from '@/components/cliente-portal/StorePromoCarousel'
import { useExperience } from './ExperienceProvider'
import { ProductActions } from './ProductActions'

export interface ClientCartUiState {
  itemCount: number
  open: () => void
}

interface ClientStoreProps {
  initialCart?:boolean
  initialProduct?:string
  onCompraFinalizada?: () => void
  repeatItems?: CarrinhoItem[] | null
  onRepeatConsumed?: () => void
  onCartUiChange?: (state: ClientCartUiState | null) => void
}

type StoreProduct = Produto & {
  variacaoLabel?: string | null
  corLabel?: string | null
  modeloLabel?: string | null
  variantes?: StoreProduct[]
}

export interface CarrinhoItem {
  produto: Produto
  quantidade: number
}

interface SelecaoFrete {
  tipoEntrega: TipoEntrega
  valorFrete: number
  prazoEntrega: string
  cepEntrega: string
  melhorEnvioServiceId?: string
}

interface CupomAplicado {
  codigo: string
  descricao: string | null
  tipoDesconto: 'percentual' | 'fixo'
  valor: number
  desconto: number
  influenciadorNome: string | null
}

const searchText = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')

export function ClientStore({
  onCompraFinalizada, initialCart, initialProduct,
  repeatItems,
  onRepeatConsumed,
  onCartUiChange,
}: ClientStoreProps) {
  const { preferences, ready } = useExperience()
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const consumed = useRef(false)
  useEffect(() => {
    if (repeatItems && !consumed.current) { consumed.current = true; onRepeatConsumed?.() }
  }, [repeatItems, onRepeatConsumed])
  const cartRevision = useRef(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [produtos, setProdutos] = useState<StoreProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [carrinho, setCarrinho] = useState<CarrinhoItem[]>(() => repeatItems || [])
  const [signals,setSignals]=useState(false)
  const touchedCart=useRef(false)
  const cartCount=carrinho.reduce((n,i)=>n+i.quantidade,0)
  useEffect(()=>{
    if(!signals||(!cartCount&&!touchedCart.current))return
    touchedCart.current=true
    const timer=setTimeout(()=>{void fetch('/api/cliente/portal/carrinho-sinal',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({count:cartCount}),keepalive:true}).catch(()=>{})},400)
    return ()=>clearTimeout(timer)
  },[signals,cartCount])
  const [checkoutOpen, setCheckoutOpen] = useState(() => Boolean(repeatItems?.length || initialCart))
  const [observacoes, setObservacoes] = useState('')
  const [finalizando, setFinalizando] = useState(false)
  const [cepCliente, setCepCliente] = useState<string | null>(null)
  const [enderecoEntrega, setEnderecoEntrega] = useState('')
  const [freteSelecionado, setFreteSelecionado] = useState<SelecaoFrete | null>(null)
  const [cupomCodigo, setCupomCodigo] = useState('')
  const [cupomAplicado, setCupomAplicado] = useState<CupomAplicado | null>(null)
  const [giftInput,setGiftInput]=useState('')
  const [giftApplied,setGiftApplied]=useState<{code:string;availableCents:number;appliedCents:number}|null>(null)
  const [giftChecking,setGiftChecking]=useState(false)
  const [giftRedemptionEnabled,setGiftRedemptionEnabled]=useState(false)
  useEffect(()=>{
    let live=true
    fetch('/api/cliente/portal/capacidades',{credentials:'same-origin',cache:'no-store'})
      .then(async(res)=>res.ok?res.json():null)
      .then((result)=>{if(live)setGiftRedemptionEnabled(Boolean(result?.giftRedemptionEnabled));setSignals(result?.marketingSignalsEnabled===true)})
      .catch(()=>{if(live)setGiftRedemptionEnabled(false)})
    return ()=>{live=false}
  },[])
  const [validandoCupom, setValidandoCupom] = useState(false)
  const [vendaEmPagamento, setVendaEmPagamento] = useState<Venda | null>(null)
  const [sucessoVisivel, setSucessoVisivel] = useState(false)
  const [siggmaOrderWriteConfigured, setSiggmaOrderWriteConfigured] = useState(false)
  const openedFromShop=useRef(false)
  const [selectedProduct, setSelectedProduct] = useState<StoreProduct | null>(null)
  const [busca, setBusca] = useState('')
  const [marcaSelecionada, setMarcaSelecionada] = useState('todas')
  const [buscaAberta, setBuscaAberta] = useState(false)
  const buscaInputRef = useRef<HTMLInputElement>(null)
  const [ordenacao, setOrdenacao] = useState<
    'relevancia' | 'menor-preco' | 'maior-preco' | 'nome'
  >('relevancia')

  useEffect(() => {
    let active = true
    const carregar = async () => {
      try {
        const [res, lojaStatus] = await Promise.all([
          fetch('/api/cliente/produtos', { credentials: 'same-origin' }),
          fetch('/api/cliente/loja/status', { credentials: 'same-origin', cache: 'no-store' }),
        ])
        if (!res.ok) throw new Error('Não foi possível carregar os produtos.')
        const catalog = await res.json()
        if (!Array.isArray(catalog)) throw new Error('Catálogo indisponível.')
        if (active) { setProdutos(catalog); setLoadError(false) }
        if (lojaStatus.ok && active) {
          const status = await lojaStatus.json()
          setSiggmaOrderWriteConfigured(Boolean(status?.siggmaOrderWriteConfigured))
        }
        const meRes = await fetch('/api/auth/me', { credentials: 'same-origin' })
        if (meRes.ok && active) {
          const me = await meRes.json()
          setCepCliente(me?.user?.cliente?.cep || null)
          setEnderecoEntrega(me?.user?.cliente?.endereco || '')
        }
      } catch (e) {
        console.error('store carregar erro:', e)
        if (active) setLoadError(true)
      } finally {
        if (active) setLoading(false)
      }
    }
    void carregar()
    return () => { active = false }
  }, [refreshKey])

  useEffect(()=>{
    if(!initialProduct || openedFromShop.current || loading || loadError)return
    const p=produtos.find(p=>p.id===initialProduct || p.variantes?.some(v=>v.id===initialProduct))
    openedFromShop.current=true
    if(p)setSelectedProduct(p)
    else toast.info('Este produto não está disponível na loja.')
  },[initialProduct,produtos,loading,loadError])

  const marcas = useMemo(
    () => [...new Set([...produtos.map(getProductBrand), MARCA_PERSONALIZAVEIS])]
      .filter((marca) => marca !== SEM_MARCA)
      .sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [produtos]
  )

  const produtosFiltrados = useMemo(() => {
    const termo = searchText(busca.trim())
    const filtrados = produtos.filter((produto) => {
      const bateBusca =
        !termo ||
        searchText(produto.nome).includes(termo) ||
        searchText(produto.categoria).includes(termo) ||
        searchText(getProductBrand(produto)).includes(termo) ||
        searchText(produto.descricao || '').includes(termo)

      return Boolean(bateBusca) &&
        (marcaSelecionada === 'todas' || getProductBrand(produto) === marcaSelecionada) &&
        (!favoritesOnly || preferences.some(row => row.produtoId === produto.id && row.favorite))
    })

    return [...filtrados].sort((a, b) => {
      const aSemEstoque = !a.estoqueIlimitado && a.estoque <= 0
      const bSemEstoque = !b.estoqueIlimitado && b.estoque <= 0
      if (aSemEstoque !== bSemEstoque) return aSemEstoque ? 1 : -1

      const priceA = a.precoPromo ?? a.preco
      const priceB = b.precoPromo ?? b.preco
      if (ordenacao === 'menor-preco') return priceA - priceB
      if (ordenacao === 'maior-preco') return priceB - priceA
      if (ordenacao === 'nome') return a.nome.localeCompare(b.nome, 'pt-BR')
      return 0
    })
  }, [produtos, busca, ordenacao, favoritesOnly, preferences, marcaSelecionada])

  const subtotalNormal = carrinho.reduce((total,i)=>total+i.produto.preco*i.quantidade,0)
  const subtotal = useMemo(
    () => carrinho.reduce(
      (acc, i) => acc + precoDaCompra(i.produto,!!cupomAplicado) * i.quantidade,
      0
    ),
    [carrinho,cupomAplicado]
  )
  const valorFrete = freteSelecionado?.valorFrete ?? 0
  const descontoCupom = cupomAplicado?.desconto ?? 0
  const carrinhoTemZetta = carrinho.some((item) => Boolean(item.produto.zettaProCod))
  const checkoutZettaBloqueado = carrinhoTemZetta && !siggmaOrderWriteConfigured
  const total = Math.max(0, subtotal - descontoCupom) + valorFrete
  const totalToPay = Math.max(0,total-(giftApplied?.appliedCents||0)/100)
  const cartItemCount = carrinho.reduce((sum, item) => sum + item.quantidade, 0)
  const fmtMoeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

  useEffect(() => {
    onCartUiChange?.({
      itemCount: cartItemCount,
      open: () => setCheckoutOpen(true),
    })
  }, [cartItemCount, onCartUiChange])

  useEffect(() => {
    return () => onCartUiChange?.(null)
  }, [onCartUiChange])

  const adicionarQuantidadeAoCarrinho = (produto: Produto, quantidadeAdicionar = 1) => {
    const quantidadeAtual =
      carrinho.find((item) => item.produto.id === produto.id)?.quantidade ?? 0
    const quantidadeFinal = quantidadeAtual + quantidadeAdicionar

    if (quantidadeAdicionar <= 0) return
    if (!produto.estoqueIlimitado && quantidadeFinal > produto.estoque) {
      return toast.error('Estoque máximo atingido')
    }

    cartRevision.current += 1
    setCupomAplicado(null)
    setGiftApplied(null)
    setCarrinho((prev) => {
      const exists = prev.find((i) => i.produto.id === produto.id)

      if (exists) {
        return prev.map((i) =>
          i.produto.id === produto.id
            ? { ...i, quantidade: i.quantidade + quantidadeAdicionar }
            : i
        )
      }

      return [...prev, { produto, quantidade: quantidadeAdicionar }]
    })

    trackStoreEvent('add_to_cart',{id:produto.id,quantity:quantidadeAdicionar,value:(produto.precoPromo??produto.preco)*quantidadeAdicionar})
    toast.success(
      quantidadeAdicionar > 1
        ? `${quantidadeAdicionar}x ${produto.nome} adicionados`
        : `${produto.nome} adicionado`
    )
  }

  const adicionarAoCarrinho = (produto: Produto) => {
    adicionarQuantidadeAoCarrinho(produto, 1)
  }

  const alterarQtd = (produtoId: string, delta: number) => {
    cartRevision.current += 1
    setCupomAplicado(null)
    setGiftApplied(null)
    setCarrinho((prev) => prev
      .map((i) => {
        if (i.produto.id !== produtoId) return i
        const novaQ = i.quantidade + delta
        if (novaQ <= 0) return null
        if (!i.produto.estoqueIlimitado && novaQ > i.produto.estoque) {
          return i
        }
        return { ...i, quantidade: novaQ }
      })
      .filter(Boolean) as CarrinhoItem[])
  }

  const removerItem = (produtoId: string) => {
    cartRevision.current += 1
    setCupomAplicado(null)
    setGiftApplied(null)
    if (carrinho.length === 1) setFreteSelecionado(null)
    setCarrinho((prev) => prev.filter((i) => i.produto.id !== produtoId))
  }

  const aplicarCupom = async () => {
    if (validandoCupom) return
    const revision = cartRevision.current
    const codigo = cupomCodigo.trim().toUpperCase()
    if (codigo.length < 3) return toast.error('Digite um código de cupom válido.')
    if (subtotal <= 0) return toast.error('Adicione produtos antes de aplicar o cupom.')

    setValidandoCupom(true)
    try {
      const res = await fetch('/api/cupons/validar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ codigo, subtotal:subtotalNormal }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Cupom inválido.')
      if (revision !== cartRevision.current) {
        toast.info('O carrinho mudou. Aplique o cupom novamente.')
        return
      }
      if (subtotalNormal - data.cupom.desconto > subtotal + 0.005 && !window.confirm('Com o cupom, os produtos passam de '+fmtMoeda(subtotal)+' para '+fmtMoeda(subtotalNormal-data.cupom.desconto)+'. Trocar a promoção pelo cupom mesmo assim?')) return
      setCupomCodigo(data.cupom.codigo)
      setCupomAplicado(data.cupom)
      setGiftApplied(null)
      toast.success(`Cupom ${data.cupom.codigo} aplicado: ${fmtMoeda(data.cupom.desconto)} de desconto.`)
    } catch (e) {
      setCupomAplicado(null)
      toast.error(e instanceof Error ? e.message : 'Não foi possível validar o cupom.')
    } finally {
      setValidandoCupom(false)
    }
  }

  const removerCupom = () => {
    setCupomAplicado(null)
    setCupomCodigo('')
    setGiftApplied(null)
  }

  const aplicarValePresente = async () => {
    if(giftChecking) return
    setGiftChecking(true)
    try {
      const response=await fetch('/api/cliente/portal/vale-validar',{method:'POST',
        credentials:'same-origin',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({code:giftInput,totalCents:Math.round(total*100)}),
      })
      const json=await response.json().catch(()=>({}))
      if(!response.ok) throw new Error(json.error||'Vale-presente indisponível.')
      setGiftApplied(json)
      toast.success('Vale-presente validado. O saldo será reservado ao finalizar o pedido.')
    }catch(e){setGiftApplied(null);toast.error(e instanceof Error?e.message:'Erro ao validar vale.')}
    finally{setGiftChecking(false)}
  }

  const finalizarCompra = async (presencial = false) => {
    if (finalizando) return
    if (carrinho.length === 0) return toast.error('Carrinho vazio')
    if (checkoutZettaBloqueado) {
      return toast.error('A compra online está indisponível no momento. Fale com a loja pelo WhatsApp.')
    }
    if (!freteSelecionado) return toast.error('Selecione uma opção de entrega')
    if(presencial && (freteSelecionado.tipoEntrega!=='retirada'||giftApplied))return toast.error('Pagamento na loja disponível somente para retirada, sem vale-presente.')
    if(presencial&&!window.confirm('Reservar os produtos para retirada e pagamento presencial? O pedido ficará pendente até o recebimento na loja.'))return
    if (
      (freteSelecionado.tipoEntrega === 'entrega_propria' ||
        freteSelecionado.tipoEntrega === 'sedex' ||
        freteSelecionado.tipoEntrega === 'melhor_envio') &&
      !enderecoEntrega.trim()
    ) return toast.error('Informe o endereço de entrega')

    setFinalizando(true)
    try {
      const res = await fetch('/api/cliente/carrinho', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          itens: carrinho.map((i) => ({ produtoId: i.produto.id, quantidade: i.quantidade })),
          observacoes: presencial ? ['PAGAMENTO NA LOJA — aguardando recebimento presencial',observacoes].filter(Boolean).join(' | ') : observacoes || null,
          tipoEntrega: freteSelecionado.tipoEntrega,
          cepEntrega: freteSelecionado.cepEntrega,
          enderecoEntrega: freteSelecionado.tipoEntrega === 'retirada' ? null : enderecoEntrega.trim(),
          melhorEnvioServiceId: freteSelecionado.melhorEnvioServiceId || null,
          cupomCodigo: cupomAplicado?.codigo || null,
          valePresenteCodigo: giftApplied?.code || null,
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d?.error || 'Erro ao finalizar')
      }
      const created=await res.json()
      if(created.status==='concluida'&&created.mercadoPagoStatus==='paid_gift') {
        onPagamentoAprovado(created)
        return
      }
      if(presencial){
        setCarrinho([]);setObservacoes('');setFreteSelecionado(null);setCupomAplicado(null);setCupomCodigo('');setCheckoutOpen(false);onCompraFinalizada?.();setRefreshKey(v=>v+1);toast.success('Pedido reservado! Pague na loja. Nenhum pagamento foi registrado.');return
      }
      setVendaEmPagamento(created)
      toast.info('Pedido criado! Escolha a forma de pagamento abaixo.')
    } catch (e: any) {
      toast.error(e.message || 'Erro ao finalizar compra')
    } finally {
      setFinalizando(false)
    }
  }

  const onPagamentoAprovado = (paid:Pick<Venda,'id'|'total'>|null=vendaEmPagamento) => {
    if(paid)trackStoreEvent('purchase',{id:paid.id,value:paid.total})
    toast.success('Pagamento aprovado! Compra realizada com sucesso.')
    setSucessoVisivel(true)
    setCarrinho([])
    setObservacoes('')
    setFreteSelecionado(null)
    setCupomAplicado(null)
    setCupomCodigo('')
    setGiftInput('')
    setGiftApplied(null)
    setVendaEmPagamento(null)
    setCheckoutOpen(false)
    onCompraFinalizada?.()
    setRefreshKey((value) => value + 1)
    setTimeout(() => setSucessoVisivel(false), 2500)
  }

  const cancelarPagamento = () => {
    setVendaEmPagamento(null)
    setCheckoutOpen(false)
    toast.info('Checkout cancelado — sua venda ficou como pendente.')
  }

  const requiresEndereco =
    freteSelecionado?.tipoEntrega === 'entrega_propria' ||
    freteSelecionado?.tipoEntrega === 'sedex' ||
    freteSelecionado?.tipoEntrega === 'melhor_envio'
  const whatsappLoja = matilhaWhatsAppUrl('Olá! Preciso de ajuda com uma compra na loja da Matilha Prado.')
  const whatsappPedido = matilhaWhatsAppUrl([
    'Olá! Gostaria de consultar a disponibilidade destes produtos:',
    ...carrinho.map((item) => `${item.quantidade}x ${item.produto.nome}`),
    `Subtotal exibido no site: ${fmtMoeda(subtotal)}.`,
    'Podem confirmar os valores, a entrega e como concluir a compra?',
  ].join('\n'))

  return (
    <div className="space-y-5 pb-8 sm:space-y-7">
      <StoreHero
        whatsappUrl={whatsappLoja}
        productsCount={produtos.length}
        brandsCount={marcas.filter((marca) => produtos.some((produto) => getProductBrand(produto) === marca)).length}
      />
      <StorePromoCarousel />


      {!loading && produtos.some((produto) => produto.zettaProCod) && !siggmaOrderWriteConfigured && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="p-4 text-sm text-amber-900">
            Precisa de ajuda para comprar? Nossa equipe pode confirmar os produtos e a entrega pelo WhatsApp.
          </CardContent>
        </Card>
      )}

      {loading && <SkeletonLoader type="cards" count={8} />}

      {!loading && loadError && (
        <Card role="alert"><CardContent className="space-y-3 p-6 text-center">
          <p className="font-semibold">Não foi possível carregar a loja.</p>
          <p className="text-sm text-muted-foreground">Tente novamente em instantes. Seu carrinho continua aqui.</p>
          <Button variant="outline" onClick={() => { setLoading(true); setRefreshKey(value => value + 1) }}>Tentar novamente</Button>
        </CardContent></Card>
      )}

      {!loading && (
        <section
          id="catalogo-loja"
          className="store-toolbar sticky top-2 z-30 rounded-2xl border bg-background/95 p-2 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/85 sm:p-3"
        >
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="icon"
              variant={buscaAberta || busca ? 'default' : 'outline'}
              className="size-11 shrink-0 rounded-full shadow-sm"
              aria-label={buscaAberta ? 'Fechar busca' : 'Pesquisar produtos'}
              aria-expanded={buscaAberta}
              onClick={() => {
                setBuscaAberta((aberta) => {
                  const next = !aberta
                  if (!aberta) {
                    window.setTimeout(() => buscaInputRef.current?.focus(), 60)
                  }
                  return next
                })
              }}
            >
              <Search className="size-4" />
            </Button>

            <div
              className={`grid min-w-0 flex-1 transition-all duration-200 ${
                buscaAberta ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0'
              }`}
            >
              <div className="min-w-0 overflow-hidden">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    ref={buscaInputRef}
                    value={busca}
                    onChange={(event) => setBusca(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        setBuscaAberta(false)
                        buscaInputRef.current?.blur()
                      }
                    }}
                    placeholder="Buscar produto, marca ou categoria..."
                    className="h-11 rounded-full bg-card pl-10 pr-10 shadow-inner"
                    aria-label="Buscar produtos"
                  />
                  {busca && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="absolute right-1 top-1/2 size-9 -translate-y-1/2 rounded-full"
                      onClick={() => {
                        setBusca('')
                        buscaInputRef.current?.focus()
                      }}
                      aria-label="Limpar busca"
                    >
                      <X className="size-4" />
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="relative shrink-0">
              <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <select
                value={ordenacao}
                onChange={(event) =>
                  setOrdenacao(event.target.value as 'relevancia' | 'menor-preco' | 'maior-preco' | 'nome')
                }
                className="h-11 w-11 cursor-pointer rounded-full border border-input bg-background pl-10 pr-0 text-transparent outline-none focus:ring-2 focus:ring-ring/40 sm:w-auto sm:min-w-40 sm:pr-8 sm:text-foreground"
                aria-label="Ordenar produtos"
                title="Ordenar produtos"
              >
                <option value="relevancia">Relevância</option>
                <option value="menor-preco">Menor preço</option>
                <option value="maior-preco">Maior preço</option>
                <option value="nome">Nome A–Z</option>
              </select>
            </div>
          </div>

          {!loading && produtos.length > 0 && (
            <div aria-label="Filtrar produtos por marca" className="mt-3 border-t border-border/70 pt-3">
              <p className="mb-2 px-1 text-sm font-semibold">Marcas</p>
              <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Marcas disponíveis">
                <Button
                  type="button"
                  size="sm"
                  variant={marcaSelecionada === 'todas' ? 'default' : 'outline'}
                  aria-pressed={marcaSelecionada === 'todas'}
                  className="shrink-0 rounded-full"
                  onClick={() => setMarcaSelecionada('todas')}
                >
                  Todas
                </Button>
                {marcas.map((marca) => {
                  const semItens = marca === MARCA_PERSONALIZAVEIS &&
                    !produtos.some((produto) => getProductBrand(produto) === MARCA_PERSONALIZAVEIS)
                  return (
                    <Button
                      key={marca}
                      type="button"
                      size="sm"
                      disabled={semItens}
                      title={semItens ? 'Itens personalizados em breve' : undefined}
                      variant={marcaSelecionada === marca ? 'default' : 'outline'}
                      aria-pressed={marcaSelecionada === marca}
                      className="shrink-0 rounded-full"
                      onClick={() => setMarcaSelecionada(marca)}
                    >
                      {marca}{semItens ? ' · Em breve' : ''}
                    </Button>
                  )
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {!loading && produtos.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          {ready && <Button size="sm" variant={favoritesOnly ? 'default' : 'outline'} aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(value => !value)}>Meus favoritos</Button>}
          <p className="text-sm text-muted-foreground" role="status">
            <strong className="text-foreground">{produtosFiltrados.length}</strong>{' '}
            {produtosFiltrados.length === 1 ? 'produto encontrado' : 'produtos encontrados'}
          </p>
          {(busca || favoritesOnly || marcaSelecionada !== 'todas') && <Button variant="ghost" size="sm" onClick={() => { setBusca(''); setFavoritesOnly(false); setMarcaSelecionada('todas') }}>Limpar filtros</Button>}
        </div>
      )}

      <div className="stagger-grid grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
        {produtosFiltrados.map((p) => (
          <Card key={p.id} className="product-card-v2 group overflow-hidden border-border/70 bg-card py-0 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg">
            <CardContent className="flex h-full flex-col gap-4 p-4 sm:p-5">
              <button
                type="button"
                onClick={() => setSelectedProduct(p)}
                className="product-media aspect-square overflow-hidden rounded-2xl border border-border/50 bg-white flex items-center justify-center"
                aria-label={`Ver detalhes de ${p.nome}`}
              >
                {p.imageUrl ? (
                  <img src={p.imageUrl} alt={p.nome} loading="lazy" className="h-full w-full object-contain p-3 transition-transform duration-500 motion-safe:group-hover:scale-[1.04] sm:p-4" />
                ) : <Package className="size-12 text-muted-foreground/40" />}
              </button>
              <button
                type="button"
                onClick={() => setSelectedProduct(p)}
                className="flex-1 min-w-0 text-left"
              >
                <p className="min-h-12 line-clamp-2 text-base font-semibold leading-snug tracking-tight group-hover:text-primary sm:text-lg">{p.nome}</p>
                <p className="mt-1 truncate text-xs text-muted-foreground">{p.categoria}</p>
                <p className="mt-2 text-xs font-semibold text-primary">Ver fotos e detalhes →</p>
                {(isClothingProduct(p) || (p.variantes && p.variantes.length > 1)) && (
                  <Badge variant="outline" className="mt-2 border-primary/25 bg-primary/5 text-primary">
                    {isClothingProduct(p)
                      ? 'Escolha o tamanho: P · M · G · GG'
                      : p.variantes?.some((variant) => Boolean(variant.modeloLabel))
                        ? 'Escolher modelo e cor'
                        : p.variantes?.some((variant) => Boolean(variant.corLabel))
                          ? 'Opções de cores'
                          : (p.variantes?.length || 0) + ' variações disponíveis'}
                  </Badge>
                )}
              </button>
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  {p.precoPromo ? (
                    <div><span className="text-xs line-through text-muted-foreground">{fmtMoeda(p.preco)}</span><p className="text-xl font-extrabold tracking-tight text-primary">{fmtMoeda(p.precoPromo)}</p></div>
                  ) : <p className="text-xl font-extrabold tracking-tight">{fmtMoeda(p.preco)}</p>}
                </div>
                <Badge
                  variant="secondary"
                  className={`shrink-0 text-[11px] ${
                    p.estoqueIlimitado || p.estoque > 0
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {p.estoqueIlimitado ? 'Disponível' : p.estoque > 0 ? `${p.estoque} em estoque` : 'Sem estoque'}
                </Badge>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  if (isClothingProduct(p) || (p.variantes && p.variantes.length > 1)) {
                    setSelectedProduct(p)
                    return
                  }
                  adicionarAoCarrinho(p)
                }}
                disabled={!isClothingProduct(p) && !p.estoqueIlimitado && p.estoque <= 0}
                className="btn-brand h-12 text-sm font-semibold shadow-sm"
              >
                <Plus className="size-3.5" />
                {(isClothingProduct(p) || (p.variantes && p.variantes.length > 1)) ? (isClothingProduct(p) ? 'Escolher tamanho' : 'Escolher variação') : 'Adicionar'}
              </Button>
              <ProductActions product={p} />
            </CardContent>
          </Card>
        ))}
      </div>

      <ProductDetailsDialog initialVariant={initialProduct}
        product={selectedProduct}
        open={Boolean(selectedProduct)}
        onOpenChange={(open) => {
          if (!open) setSelectedProduct(null)
        }}
        onAddToCart={(details, quantity) => {
          adicionarQuantidadeAoCarrinho(details as StoreProduct, quantity)
        }}
      />

      {!loading && !loadError && produtos.length > 0 && produtosFiltrados.length === 0 && (
        <Card><CardContent className="space-y-3 p-8 text-center">
          <Search className="mx-auto size-8 text-muted-foreground" />
          <p className="font-semibold">Nenhum produto encontrado.</p>
          <p className="text-sm text-muted-foreground">Tente outro nome ou limpe os filtros.</p>
          <Button variant="outline" onClick={() => { setBusca(''); setFavoritesOnly(false) }}>Ver todos os produtos</Button>
        </CardContent></Card>
      )}

      {!loading && !loadError && produtos.length === 0 && (
        <Card><CardContent className="p-8 sm:p-12 text-center"><Package className="size-12 text-muted-foreground/40 mx-auto mb-3" /><p className="text-muted-foreground">Nenhum produto disponível no momento.</p></CardContent></Card>
      )}

      <Sheet open={checkoutOpen} onOpenChange={(open) => {
        if (finalizando) return
        setCheckoutOpen(open)
        if (!open) setFreteSelecionado(null)
      }}>
            <SheetContent
              className="cart-sheet w-full sm:max-w-lg gap-0 overflow-hidden [&>button]:size-11 [&>button]:top-3 [&>button]:right-3 [&>button]:flex [&>button]:items-center [&>button]:justify-center"
              onInteractOutside={(event) => { if (vendaEmPagamento || finalizando) event.preventDefault() }}
              onCloseAutoFocus={(event) => { event.preventDefault() }}
            >
              <CardHeader className="shrink-0 border-b bg-muted/30 p-5 pr-16">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <SheetTitle className="flex items-center gap-2 text-lg">
                      {vendaEmPagamento ? (sucessoVisivel ? <><PartyPopper className="size-5 text-green-600" /> Compra realizada!</> : <><Sparkles className="size-5 text-primary" /> Pagamento</>) : <><ShoppingCart className="size-5" /> Seu carrinho</>}
                    </SheetTitle>
                    <SheetDescription className="mt-1">Confira os produtos, a entrega e o pagamento.</SheetDescription>
                    {!vendaEmPagamento && carrinho.length > 0 && (
                      <p className="mt-1 text-xs text-muted-foreground">{carrinho.reduce((acc, item) => acc + item.quantidade, 0)} item(ns) selecionado(s)</p>
                    )}
                  </div>
                </div>
              </CardHeader>
              <div className="custom-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5">
              {sucessoVisivel ? (
                <div className="text-center py-6 space-y-3"><div className="size-16 rounded-full bg-green-100 text-green-600 mx-auto flex items-center justify-center"><CheckCircle2 className="size-10" /></div><p className="font-bold text-green-700">Compra realizada com sucesso!</p><p className="text-xs text-muted-foreground">Você receberá atualizações por aqui mesmo.</p></div>
              ) : vendaEmPagamento ? (
                <>
                  <Button variant="ghost" size="sm" className="h-11 text-sm mb-1" onClick={() => { setVendaEmPagamento(null); setFreteSelecionado(null) }}><ArrowLeft className="size-4" /> Voltar ao carrinho</Button>
                  <PagamentoCheckout vendaId={vendaEmPagamento.id} total={Math.max(0,vendaEmPagamento.total-(vendaEmPagamento.creditoPresenteCentavos||0)/100)} onAprovado={onPagamentoAprovado} onCancelar={cancelarPagamento} />
                </>
              ) : carrinho.length === 0 ? (
                <div className="py-12 text-center space-y-4"><ShoppingCart className="size-12 mx-auto text-primary/50" /><p className="text-lg font-semibold">Seu carrinho está vazio</p><p className="text-sm text-muted-foreground">Escolha algo especial para o seu pet.</p><Button variant="outline" className="h-11" onClick={() => setCheckoutOpen(false)}>Continuar comprando</Button></div>
              ) : (
                <>
                  <div className="space-y-2">
                    {carrinho.map((i) => (
                      <div key={i.produto.id} className="rounded-xl border border-border p-3">
                        <div className="flex items-start gap-3">
                          <div className="size-12 bg-muted rounded-lg flex items-center justify-center shrink-0 overflow-hidden">
                            {i.produto.imageUrl ? <img src={i.produto.imageUrl} alt={i.produto.nome} className="h-full w-full object-contain p-1" /> : <Package className="size-5 text-muted-foreground" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold leading-snug line-clamp-2">{i.produto.nome}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{fmtMoeda(precoDaCompra(i.produto,!!cupomAplicado))} cada</p>
                          </div>
                          <Button size="icon" variant="ghost" className="size-11 shrink-0 text-destructive" onClick={() => removerItem(i.produto.id)} aria-label={`Remover ${i.produto.nome}`}>
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <div className="flex items-center rounded-lg border bg-background">
                            <Button size="icon" variant="ghost" className="size-11 rounded-r-none" aria-label={`Diminuir quantidade de ${i.produto.nome}`} disabled={i.quantidade <= 1 || finalizando} onClick={() => alterarQtd(i.produto.id, -1)}><Minus className="size-4" /></Button>
                            <span aria-live="polite" className="w-8 text-center text-sm font-semibold tabular-nums">{i.quantidade}</span>
                            <Button size="icon" variant="ghost" className="size-11 rounded-l-none" aria-label={`Aumentar quantidade de ${i.produto.nome}`} disabled={(!i.produto.estoqueIlimitado && i.quantidade >= i.produto.estoque) || finalizando} onClick={() => alterarQtd(i.produto.id, 1)}><Plus className="size-4" /></Button>
                          </div>
                          <p className="text-sm font-bold">{fmtMoeda(precoDaCompra(i.produto,!!cupomAplicado) * i.quantidade)}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-border pt-3 space-y-2">
                    <div className="flex items-center gap-2"><TicketPercent className="size-4 text-primary" /><p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Cupom de desconto</p></div>
                    <p className="text-xs text-muted-foreground">Um desconto por compra. O cupom substitui as promoções e é calculado sobre o preço normal. Remova o cupom para recuperar as ofertas.</p>
                    <div className="flex gap-2">
                      <Input
                        value={cupomCodigo}
                        onChange={(e) => { setCupomCodigo(e.target.value.toUpperCase()); if (cupomAplicado) {setCupomAplicado(null);setGiftApplied(null)} }}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void aplicarCupom() } }}
                        placeholder="Ex.: MATILHA10"
                        maxLength={30}
                        aria-label="Código do cupom de desconto"
                        className="min-w-0 h-11 uppercase font-mono"
                        disabled={validandoCupom}
                      />
                      <Button type="button" variant="outline" onClick={() => void aplicarCupom()} disabled={validandoCupom || cupomCodigo.trim().length < 3}>
                        {validandoCupom ? <Loader2 className="size-4 animate-spin" /> : 'Aplicar'}
                      </Button>
                    </div>
                    {cupomAplicado && (
                      <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-green-800">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0"><p className="text-sm font-semibold">{cupomAplicado.codigo} aplicado</p><p className="text-xs">Você economizou {fmtMoeda(cupomAplicado.desconto)}.{cupomAplicado.influenciadorNome ? ` Indicação de ${cupomAplicado.influenciadorNome}.` : ''}</p></div>
                          <Button type="button" size="icon" variant="ghost" className="size-7 text-green-800" onClick={removerCupom} aria-label="Remover cupom"><X className="size-4" /></Button>
                        </div>
                      </div>
                    )}
                    <p className="text-[11px] text-muted-foreground">O desconto é aplicado aos produtos. O frete não entra no cálculo.</p>
                    {giftRedemptionEnabled && <div className="space-y-2 rounded-lg border p-3">
                      <p className="text-xs font-semibold">Vale-presente (crédito de pagamento)</p>
                      <div className="flex gap-2">
                        <Input className="h-11 min-w-0 uppercase" value={giftInput} maxLength={80}
                          onChange={(e)=>{setGiftInput(e.target.value.toUpperCase());setGiftApplied(null)}}
                          placeholder="MP-PRES-..." aria-label="Código do vale-presente"/>
                        <Button variant="outline" disabled={giftChecking||giftInput.trim().length<6}
                          onClick={()=>void aplicarValePresente()}>{giftChecking?'Conferindo...':'Validar'}</Button>
                      </div>
                      {giftApplied&&<div className="text-xs text-green-700">
                        Saldo disponível: {fmtMoeda(giftApplied.availableCents/100)} · Crédito previsto: {fmtMoeda(Math.min(total,giftApplied.availableCents/100))}
                        <Button size="sm" variant="ghost" onClick={()=>{setGiftApplied(null);setGiftInput('')}}>Remover</Button>
                      </div>}
                      <p className="text-[11px] text-muted-foreground">O crédito é descontado apenas do valor a pagar. O total fiscal da compra permanece inalterado.</p>
                    </div>}
                  </div>

                  <div className="border-t border-border pt-3">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-2">Entrega</p>
                    <FreteCalculator cepInicial={cepCliente} onSelect={(info) => setFreteSelecionado(info)} onClear={() => setFreteSelecionado(null)} compact />
                    {freteSelecionado && <div className="mt-3 rounded-xl border bg-primary/5 p-3 text-sm" role="status"><strong>{freteSelecionado.tipoEntrega === 'retirada' ? 'Retirada na loja' : 'Entrega no endereço informado'}</strong><p>{freteSelecionado.valorFrete === 0 ? 'Grátis' : fmtMoeda(freteSelecionado.valorFrete)} · {freteSelecionado.prazoEntrega}</p><p className="mt-1 text-xs text-muted-foreground">Preparação após confirmação do pagamento, dentro do horário de funcionamento.</p></div>}
                  </div>

                  {requiresEndereco && (
                    <div><Label htmlFor="end-entrega">Endereço de entrega</Label><Input id="end-entrega" placeholder="Rua, número, complemento, bairro" value={enderecoEntrega} onChange={(e) => setEnderecoEntrega(e.target.value)} /><p className="text-[11px] text-muted-foreground mt-1">Usaremos o CEP informado acima para calcular o frete.</p></div>
                  )}

                  <div><Label htmlFor="obs">Observações (opcional)</Label><Textarea id="obs" rows={2} placeholder="Instruções para entrega, retirada..." value={observacoes} onChange={(e) => setObservacoes(e.target.value)} /></div>

                  <div className="border-t border-border pt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-sm"><span className="text-muted-foreground">Subtotal</span><span>{fmtMoeda(subtotal)}</span></div>
                    {descontoCupom > 0 && <div className="flex items-center justify-between text-sm text-green-700"><span>Desconto ({cupomAplicado?.codigo})</span><span>- {fmtMoeda(descontoCupom)}</span></div>}
                    {giftApplied&&<div className="flex items-center justify-between text-sm text-green-700"><span>Crédito do vale</span><span>- {fmtMoeda(Math.min(total,giftApplied.availableCents/100))}</span></div>}
                    <div className="flex items-center justify-between text-sm"><span className="text-muted-foreground">Frete</span><span>{freteSelecionado ? (freteSelecionado.valorFrete === 0 ? 'Grátis' : fmtMoeda(freteSelecionado.valorFrete)) : '—'}</span></div>
                    <div className="flex items-center justify-between text-lg font-bold pt-1"><span>Total da compra</span><span className="text-primary">{fmtMoeda(total)}</span></div>
                    {giftApplied&&<div className="flex items-center justify-between text-base font-bold text-primary"><span>A pagar após o vale</span><span>{fmtMoeda(totalToPay)}</span></div>}
                  </div>

                  {checkoutZettaBloqueado && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                      <p className="font-semibold">Continue sua compra com a nossa equipe</p>
                      <p className="mt-1 text-sm leading-relaxed">A finalização pelo site está indisponível no momento. Envie os itens pelo WhatsApp para confirmar valores e entrega.</p>
                      <Button asChild variant="outline" size="sm" className="mt-3 bg-white">
                        <a href={whatsappPedido} target="_blank" rel="noreferrer">
                          <MessageCircle className="size-4" /> Falar no WhatsApp
                        </a>
                      </Button>
                    </div>
                  )}

                </>
              )}
              </div>
              {!vendaEmPagamento && carrinho.length > 0 && (
                <div className="cart-footer shrink-0 border-t bg-background p-4 space-y-3 sm:p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="text-sm text-muted-foreground">{freteSelecionado ? 'Total da compra' : 'Subtotal · frete a calcular'}</span><strong className="text-xl text-primary tabular-nums">{fmtMoeda(total)}</strong></div>
                  {checkoutZettaBloqueado ? <Button asChild className="w-full btn-brand min-h-12 h-auto whitespace-normal py-3"><a href={whatsappPedido} target="_blank" rel="noreferrer"><MessageCircle className="size-4 shrink-0" /> Consultar compra no WhatsApp</a></Button> : <Button
                    className="w-full btn-brand min-h-12 h-auto whitespace-normal py-3 text-sm"
                    onClick={()=>void finalizarCompra()}
                    disabled={finalizando || !freteSelecionado || checkoutZettaBloqueado}
                  >
                    <CheckCircle2 className="size-4" />
                    {finalizando
                      ? 'Processando...'
                      : checkoutZettaBloqueado
                        ? 'Compra online indisponível'
                        : !freteSelecionado
                          ? 'Selecione uma opção de entrega'
                          : 'Confirmar compra'}
                  </Button>}
                  {!checkoutZettaBloqueado && freteSelecionado?.tipoEntrega==='retirada' && !giftApplied && <Button variant="outline" className="w-full min-h-12" disabled={finalizando} onClick={()=>void finalizarCompra(true)}>Pagar na loja (teste)</Button>}
                </div>
              )}
            </SheetContent>
      </Sheet>
    </div>
  )
}
