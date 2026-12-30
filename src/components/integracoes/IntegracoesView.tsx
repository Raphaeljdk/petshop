'use client'

import { MOTOBOY_REGIOES } from '@/lib/motoboy'

import { useEffect, useRef, useState } from 'react'
import {
  Plug,
  CheckCircle2,
  XCircle,
  CreditCard,
  Bike,
  Info,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Eye,
  EyeOff,
  Package,
} from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type {
  ConfiguracaoFrete,
  ConfiguracaoPagamento,
  Integracao,
} from '@/lib/types'
import { toast } from 'sonner'
import { groupMarketplaceListings } from '@/lib/product-variants'
import { Input } from '@/components/ui/input'
import { SkuReconciliationAudit } from './SkuReconciliationAudit'

type EstadoIntegracoes = {
  pagamento: ConfiguracaoPagamento | null
  frete: ConfiguracaoFrete | null
  outras: Integracao[]
}

type MercadoLivreStatus = {
  configured: boolean
  connected: boolean
  catalogAccess: boolean
  databaseReady: boolean
  sellerId: string | null
  tokenExpired: boolean
  lastSync?: string | null
  error?: string | null
}
type MercadoLivreItem = {
  id: string
  title: string
  price: number | null
  currency: string
  quantity: number
  status: string
  subStatus?: string[]
  localStock?: number | null
  permalink: string | null
  thumbnail: string | null
  imported: boolean
  published: boolean
  productId: string | null
}
type MercadoLivreItems = { items: MercadoLivreItem[]; page: number; total: number }
type MlStockMismatch = {
  id:string;nome:string;sku:string|null;mlItemId:string|null;
  estoque:number;estoqueMercadoLivre:number;ativo:boolean
}

type AmazonStatus = {
  configured: boolean
  connected: boolean
  catalogAccess: boolean
  sellerId: string | null
  marketplaceId: string
  lastSync?: string | null
  missing?: string[]
  error?: string | null
  errorCode?: string | null
}
type AmazonItem = {
  sku: string
  asin: string | null
  title: string
  price: number | null
  currency: string
  quantity: number
  localStock?: number | null
  status: string[]
  imageUrl: string | null
  productType: string | null
  imported: boolean
  published: boolean
  productId: string | null
}
type AmazonItems = {
  items: AmazonItem[]
  page: number
  total: number
  truncated?: boolean
}
type ReconciliationSummary={externalOrders:number;registeredOrders:number;missingOrders:number;externalTotal:number;registeredTotal:number;unknownExternalTotal:number;valueDifferences:number;historicalStockReview:number;localOnlyOrders:number;localOnlyTotal:number;localPeriodTotal:number|null;completeSource:boolean|null}
type FinancialGroup=Record<string,{count:number;amountCents:number}>
type FinancialSnapshot={
  since:string;until:string
  mercadoLivre:{data:{ordersRequested:number;ordersReported:number;invalid:number;byType:FinancialGroup;complete:boolean}|null;error:string|null}
  amazon:{data:{ordersRequested:number;ordersReported:number;transactions:number;invalid:number;withoutLocalOrder:number;byStatus:FinancialGroup;byType:FinancialGroup;complete:boolean}|null;error:string|null}
}
const moneyCents=(value:number)=>(value/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
type AutoSyncState={
  enabled:boolean
  stockWritesEnabled:boolean
  intervalMinutes:number|null
  status:{
    status:string
    lastStartedAt:string|null
    lastFinishedAt:string|null
    lastSuccessAt:string|null
    lastMlUpdated:number
    lastMlActivated:number
    lastLocalPublished:number
    lastLocalHidden:number
    lastBlockedListings:number
    lastAmazonUpdated:number
    lastSalesImported:number
    lastErrors:string|null
  }|null
  issues:Array<{channel:string;title:string;category:string;error:string;retryAfter:string|null}>
}

function mercadoLivreOAuthErrorMessage(
  code: string | null,
  detail?: string | null
) {
  const messages: Record<string, string> = {
    invalid_client: 'Client ID ou Client Secret inválido. Confirme que são da aplicação Mercado Livre, não da aplicação Mercado Pago.',
    invalid_grant: 'A autorização expirou, já foi usada ou não corresponde à Redirect URI configurada. Reconecte a conta.',
    invalid_request: 'O Mercado Livre rejeitou os parâmetros do OAuth. Confira Redirect URI e a opção PKCE do aplicativo.',
    invalid_scope: 'Os escopos/permissões do aplicativo Mercado Livre estão incompatíveis.',
    forbidden: 'O Mercado Livre bloqueou o acesso. Confira a conta vendedora, permissões e situação do aplicativo.',
    unauthorized_client: 'A aplicação não tem autorização para gerar token para esta conta.',
    unauthorized_application: 'A aplicação Mercado Livre está bloqueada ou indisponível.',
    invalid_operator_user_id: 'A autorização precisa ser feita pela conta principal/administradora do Mercado Livre, não por colaborador.',
    access_denied: 'A autorização foi negada no Mercado Livre.',
  }
  const message =
    messages[code || ''] ||
    'A autorização do Mercado Livre falhou. Confira as credenciais do aplicativo e tente novamente.'
  return detail ? `${message} Detalhe do Mercado Livre: ${detail}` : message
}

export function IntegracoesView() {
  const [estado, setEstado] = useState<EstadoIntegracoes>({
    pagamento: null,
    frete: null,
    outras: [],
  })
  const [loading, setLoading] = useState(true)
  const [mercadoLivre, setMercadoLivre] = useState<MercadoLivreStatus | null>(null)
  const [mlItems, setMlItems] = useState<MercadoLivreItems | null>(null)
  const [mlPage, setMlPage] = useState(1)
  const [mlLoading, setMlLoading] = useState(false)
  const [mlError, setMlError] = useState('')
  const [mlSyncing, setMlSyncing] = useState(false)
  const [mlRefresh, setMlRefresh] = useState(0)
  const [mlPublishingId, setMlPublishingId] = useState<string | null>(null)
  const [mlStockMismatches,setMlStockMismatches]=useState<{total:number;items:MlStockMismatch[]}|null>(null)
  const [stockSelected,setStockSelected]=useState<string|null>(null)
  const [stockDraft,setStockDraft]=useState('')
  const [stockSaving,setStockSaving]=useState(false)
  const mlAutoSyncDone = useRef(false)
  useEffect(()=>{
    if(!mercadoLivre?.connected)return
    let active=true
    const load=()=>{
      void fetch('/api/integracoes/mercado-livre/estoque/conferir',{
        credentials:'same-origin',cache:'no-store'
      }).then(async r=>r.ok?r.json():null)
        .then(x=>{if(active&&x)setMlStockMismatches(x)})
        .catch(()=>{})
    }
    load()
    const interval=setInterval(load,5*60*1000)
    return ()=>{active=false;clearInterval(interval)}
  },[mercadoLivre?.connected,mlRefresh])

  const [amazon, setAmazon] = useState<AmazonStatus | null>(null)
  const [amazonItems, setAmazonItems] = useState<AmazonItems | null>(null)
  const [amazonPage, setAmazonPage] = useState(1)
  const [amazonLoading, setAmazonLoading] = useState(false)
  const [amazonError, setAmazonError] = useState('')
  const [amazonSyncing, setAmazonSyncing] = useState(false)
  const [amazonRefresh, setAmazonRefresh] = useState(0)
  const [amazonPublishingId, setAmazonPublishingId] = useState<string | null>(null)
  const [marketplaceSalesSyncing, setMarketplaceSalesSyncing] = useState(false)
  const [reconciliation,setReconciliation]=useState<{mercadoLivre:ReconciliationSummary|null;amazon:ReconciliationSummary|null}|null>(null)
  const [financial,setFinancial]=useState<FinancialSnapshot|null>(null)
  const [financialLoading,setFinancialLoading]=useState(false)
  const [financialError,setFinancialError]=useState('')
  const consultarFinanceiro=async()=>{
    if(financialLoading)return
    setFinancialLoading(true);setFinancialError('');setFinancial(null)
    try{
      const response=await fetch('/api/integracoes/marketplaces/financeiro',{credentials:'same-origin',cache:'no-store'})
      if(!response.ok)throw new Error('Consulta financeira indisponível.')
      setFinancial(await response.json())
    }catch(error){setFinancialError(error instanceof Error?error.message:'Falha na consulta.')}
    finally{setFinancialLoading(false)}
  }
  const autoAttempt=useRef(0)
  const [autoSync,setAutoSync]=useState<AutoSyncState|null>(null)
  const loadAutoSync=async()=>{
    try{
      const response=await fetch('/api/integracoes/marketplaces/vendas/sincronizar',{
        credentials:'same-origin',cache:'no-store'})
      if(response.ok)setAutoSync(await response.json())
    }catch{ /* Mantém o catálogo disponível quando o diagnóstico está indisponível. */ }
  }
  useEffect(()=>{
    void loadAutoSync()
    const timer=setInterval(()=>void loadAutoSync(),60_000)
    return ()=>clearInterval(timer)
  },[])
  const amazonAutoSyncDone = useRef(false)

  useEffect(() => {
    if (!mercadoLivre?.connected) return
    const controller = new AbortController()
    async function loadItems() {
      setMlLoading(true)
      setMlError('')
      try {
        const response = await fetch(`/api/integracoes/mercado-livre/itens?page=${mlPage}`, { cache: 'no-store', signal: controller.signal })
        if (!response.ok) throw new Error('Não foi possível buscar os anúncios. Reconecte a conta se o problema continuar.')
        const data = await response.json() as MercadoLivreItems
        setMlItems(data)
      } catch {
        if (!controller.signal.aborted) setMlError('Não foi possível buscar os anúncios. Reconecte a conta se o problema continuar.')
      } finally {
        if (!controller.signal.aborted) setMlLoading(false)
      }
    }
    void loadItems()
    return () => controller.abort()
  }, [mercadoLivre?.connected, mlPage, mlRefresh])

  useEffect(() => {
    if (!amazon?.connected) return
    const controller = new AbortController()

    async function loadAmazonItems() {
      setAmazonLoading(true)
      setAmazonError('')
      try {
        const response = await fetch(
          `/api/integracoes/amazon/itens?page=${amazonPage}`,
          {
            cache: 'no-store',
            signal: controller.signal,
          }
        )
        const data = await response.json().catch(() => ({}))
        if (!response.ok) {
          throw new Error(
            data?.error || 'Não foi possível buscar os anúncios da Amazon.'
          )
        }
        setAmazonItems(data as AmazonItems)
      } catch (error) {
        if (!controller.signal.aborted) {
          setAmazonError(
            error instanceof Error
              ? error.message
              : 'Não foi possível buscar os anúncios da Amazon.'
          )
        }
      } finally {
        if (!controller.signal.aborted) setAmazonLoading(false)
      }
    }

    void loadAmazonItems()
    return () => controller.abort()
  }, [amazon?.connected, amazonPage, amazonRefresh])

  useEffect(() => {
    let cancelado = false

    async function carregar() {
      try {
        const [pagamentoRes, freteRes, integracoesRes, mlRes, amazonRes] = await Promise.all([
          fetch('/api/pagamento/config', { credentials: 'same-origin' }),
          fetch('/api/frete/config', { credentials: 'same-origin' }),
          fetch('/api/integracoes', { credentials: 'same-origin' }),
          fetch('/api/integracoes/mercado-livre/status', { credentials: 'same-origin', cache: 'no-store' }),
          fetch('/api/integracoes/amazon/status', { credentials: 'same-origin', cache: 'no-store' }),
        ])

        const pagamento = pagamentoRes.ok
          ? ((await pagamentoRes.json()) as ConfiguracaoPagamento)
          : null
        const frete = freteRes.ok
          ? ((await freteRes.json()) as ConfiguracaoFrete)
          : null
        const todas: Integracao[] = integracoesRes.ok
          ? await integracoesRes.json()
          : []
        const mlStatus: MercadoLivreStatus | null = await mlRes.json().catch(() => null)
        const amazonStatus: AmazonStatus | null = await amazonRes.json().catch(() => null)

        if (!cancelado) {
          setEstado({
            pagamento,
            frete,
            outras: todas.filter(
              (i) =>
                !['mercado_livre', 'amazon', 'mercado_pago', 'correios'].includes(
                  i.plataforma
                )
            ),
          })
          setMercadoLivre(mlStatus)
          setAmazon(amazonStatus)

          if (
            amazonStatus?.connected &&
            !amazonStatus.lastSync &&
            !amazonAutoSyncDone.current
          ) {
            amazonAutoSyncDone.current = true
            void fetch('/api/integracoes/amazon/sincronizar', {
              method: 'POST',
              credentials: 'same-origin',
            })
              .then(async (response) => {
                const payload = await response.json().catch(() => ({}))
                if (!response.ok) {
                  throw new Error(
                    payload?.error ||
                      'Amazon conectada, mas não foi possível puxar o catálogo.'
                  )
                }
                toast.success(
                  `Amazon conectada: ${payload.synchronized || 0} anúncio(s) sincronizado(s).`
                )
                if (payload.created) {
                  toast.info(
                    'Os novos produtos da Amazon foram importados ocultos.'
                  )
                }
                setAmazonRefresh((value) => value + 1)
              })
              .catch((error) => {
                toast.error(
                  error instanceof Error
                    ? error.message
                    : 'A sincronização automática da Amazon falhou.'
                )
              })
          }

          const oauthResult = new URLSearchParams(window.location.search).get('ml')
          if (
            mlStatus?.connected &&
            (!mlStatus.lastSync || oauthResult === 'connected') &&
            !mlAutoSyncDone.current
          ) {
            mlAutoSyncDone.current = true
            void fetch('/api/integracoes/mercado-livre/sincronizar', {
              method: 'POST',
              credentials: 'same-origin',
            })
              .then(async (response) => {
                const payload = await response.json().catch(() => ({}))
                if (!response.ok) {
                  throw new Error(
                    payload?.error ||
                      'Conta conectada, mas não foi possível puxar os anúncios.'
                  )
                }
                toast.success(
                  `Mercado Livre conectado: ${payload.synchronized || 0} anúncio(s) puxado(s) automaticamente.`
                )
                if (payload.created) {
                  toast.info(
                    'Os novos produtos foram importados ocultos. Publique somente os que quiser exibir.'
                  )
                }
                setMlRefresh((value) => value + 1)
                setMercadoLivre((current) =>
                  current
                    ? {
                        ...current,
                        lastSync:
                          payload.lastSync || new Date().toISOString(),
                      }
                    : current
                )
              })
              .catch((error) => {
                toast.error(
                  error instanceof Error
                    ? error.message
                    : 'Conta conectada, mas a sincronização automática falhou.'
                )
              })
          }
        }
      } catch (e) {
        console.error('integracoes erro:', e)
      } finally {
        if (!cancelado) setLoading(false)
      }
    }

    carregar()
    return () => {
      cancelado = true
    }
  }, [])

  const sincronizarMercadoLivre = async () => {
    if (mlSyncing) return

    setMlSyncing(true)
    try {
      const response = await fetch('/api/integracoes/mercado-livre/sincronizar', {
        method: 'POST',
        credentials: 'same-origin',
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data?.error || 'Não foi possível sincronizar o catálogo.')
      }

      toast.success(
        `Mercado Livre sincronizado: ${data.created || 0} novo(s) e ${data.updated || 0} atualizado(s).`
      )
      if (data.created) {
        toast.info('Produtos importados ficam ocultos até conferência do estoque físico e publicação manual.')
      }
      setMlRefresh((value) => value + 1)
      setMercadoLivre((current) =>
        current
          ? {
              ...current,
              lastSync: data.lastSync || new Date().toISOString(),
            }
          : current
      )
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível sincronizar o Mercado Livre.'
      )
    } finally {
      setMlSyncing(false)
    }
  }

  const confirmarEstoqueFisico = async (product:MlStockMismatch)=>{
    if(stockSaving||stockSelected!==product.id)return
    const raw=stockDraft.trim()
    if(!/^\d+$/.test(raw)||Number(raw)>100000){
      toast.error('Preencha um número inteiro válido para o estoque físico (0 a 100.000).')
      return
    }
    const quantity=Number(raw)
    if(!window.confirm(
      'Confirma que conferiu o estoque físico de '+product.nome+' e há '+quantity+
      ' unidade(s) disponíveis? A vitrine será '+(quantity===0?'ocultada.':'mantida no estado atual, sem reativação.')
    ))return
    setStockSaving(true)
    try{
      const response=await fetch('/api/integracoes/mercado-livre/estoque/conferir',{
        method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          productId:product.id,mlItemId:product.mlItemId,
          quantity,expectedStock:product.estoque,
        }),
      })
      const data=await response.json().catch(()=>null)
      if(!response.ok)throw new Error(data?.error||'Não foi possível confirmar o estoque.')
      toast.success('Estoque físico registrado: '+quantity+' unidade(s). A publicação manual foi preservada; confirme o anúncio no Mercado Livre separadamente.')
      setStockSelected(null);setStockDraft('')
      setMlRefresh(v=>v+1)
    }catch(error){
      toast.error(error instanceof Error?error.message:'Falha ao conferir o estoque.')
    }finally{setStockSaving(false)}
  }

  const alterarPublicacaoMercadoLivre = async (
    item: MercadoLivreItem,
    publicar: boolean
  ) => {
    if (!item.productId || mlPublishingId) return

    setMlPublishingId(item.id)
    try {
      const response = await fetch(`/api/produtos/${item.productId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ ativo: publicar }),
      })

      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.error || 'Não foi possível alterar a publicação.')
      }

      toast.success(
        publicar
          ? `${item.title} publicado na vitrine.`
          : `${item.title} ocultado da vitrine.`
      )
      setMlRefresh((value) => value + 1)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível alterar a publicação.'
      )
    } finally {
      setMlPublishingId(null)
    }
  }

  const sincronizarAmazon = async () => {
    if (amazonSyncing) return

    setAmazonSyncing(true)
    try {
      const response = await fetch('/api/integracoes/amazon/sincronizar', {
        method: 'POST',
        credentials: 'same-origin',
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(
          data?.error || 'Não foi possível sincronizar o catálogo Amazon.'
        )
      }

      toast.success(
        `Amazon sincronizada: ${data.created || 0} novo(s) e ${data.updated || 0} atualizado(s).`
      )
      if (data.created) {
        toast.info(
          'Os novos produtos da Amazon foram importados ocultos. Publique apenas os que quiser exibir.'
        )
      }
      setAmazonRefresh((value) => value + 1)
      setAmazon((current) =>
        current
          ? { ...current, lastSync: new Date().toISOString() }
          : current
      )
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível sincronizar a Amazon.'
      )
    } finally {
      setAmazonSyncing(false)
    }
  }

  const alterarPublicacaoAmazon = async (
    item: AmazonItem,
    publicar: boolean
  ) => {
    if (!item.productId || amazonPublishingId) return

    setAmazonPublishingId(item.sku)
    try {
      const response = await fetch(`/api/produtos/${item.productId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ ativo: publicar }),
      })

      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data?.error || 'Não foi possível alterar a publicação.')
      }

      toast.success(
        publicar
          ? `${item.title} publicado na vitrine.`
          : `${item.title} ocultado da vitrine.`
      )
      setAmazonRefresh((value) => value + 1)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível alterar a publicação.'
      )
    } finally {
      setAmazonPublishingId(null)
    }
  }

  const pagamentoPronto =
    estado.pagamento?.checkoutPronto ??
    Boolean(
      estado.pagamento?.mercadoPagoAtivo &&
        estado.pagamento?.mercadoPagoPublicKey
    )

  const sincronizarVendasMarketplaces = async (mode?:'historical'|'auto') => {
    if (marketplaceSalesSyncing) return
    setMarketplaceSalesSyncing(true)
    try {
      const response=await fetch('/api/integracoes/marketplaces/vendas/sincronizar'+(mode?'?mode='+mode:''),{
        method:'POST',credentials:'same-origin',
      })
      const data=await response.json().catch(()=>null)
      if(!response.ok || !data)throw new Error(data?.error||'Falha ao sincronizar.')
      if(mode==='historical'&&data.reconciliation)setReconciliation(data.reconciliation)
      if(data.busy){if(mode!=='auto')toast.info('Outra sincronização está em andamento. Os dados serão atualizados em breve.')}
      else if(data.errors?.length){
        toast.warning('Sincronização parcial: '+String(data.errors[0]).slice(0,170))
      }else if(data.imported||data.mercadoLivreUpdated||data.amazonUpdated){
        toast.success((data.imported||0)+' pedido(s) importado(s); '+(data.mercadoLivreUpdated||0)+
          ' anúncios ML e '+(data.amazonUpdated||0)+' anúncios Amazon atualizados/enviados.')
      }else toast.info('Consulta de vendas concluída. Escritas de estoque permanecem suspensas quando a proteção estiver ativa.')
      await loadAutoSync()
      setMlRefresh(v=>v+1);setAmazonRefresh(v=>v+1)
    } catch(error){
      toast.error(error instanceof Error?error.message:'Falha ao sincronizar marketplaces.')
    }finally{setMarketplaceSalesSyncing(false)}
  }

  useEffect(()=>{
    if(!autoSync?.enabled||marketplaceSalesSyncing||document.visibilityState!=='visible')return
    const now=Date.now()
    const last=autoSync.status?.lastStartedAt?new Date(autoSync.status.lastStartedAt).getTime():0
    if(now-last<30*60_000||now-autoAttempt.current<30*60_000)return
    autoAttempt.current=now
    void sincronizarVendasMarketplaces('auto')
  },[autoSync,marketplaceSalesSyncing])

  const motoboyAtivo = Boolean(estado.frete?.entregaPropriaAtiva)

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
          Integrações
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Serviços conectados ao sistema
        </p>
      </div>

      <Card className="border-blue-200 bg-blue-50/50">
        <CardContent className="p-4 flex gap-3">
          <Info className="size-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-blue-900 mb-1">
              Sobre Mercado Livre e Amazon
            </p>
            <p className="text-blue-800 text-xs leading-relaxed">
              O Hub importa vendas confirmadas por eventos e pela consulta diária de segurança. Com este painel aberto, consulta também a cada 30 minutos. Pedidos recuperados com mais de 48 horas não baixam estoque automaticamente; exigem conferência física e fiscal.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3 bg-white"
              onClick={() => void sincronizarVendasMarketplaces()}
              disabled={marketplaceSalesSyncing}
            >
              <RefreshCw className={`size-4 ${marketplaceSalesSyncing ? 'animate-spin' : ''}`} />
              {marketplaceSalesSyncing ? 'Sincronizando...' : 'Consultar novas vendas agora'}
            </Button>
            <Button type="button" variant="outline" size="sm" className="mt-3 ml-2 bg-white" disabled={marketplaceSalesSyncing}
              onClick={()=>{if(window.confirm('Recuperar pedidos dos últimos 30 dias? Pedidos antigos exigirão conferência de estoque e fiscal.'))void sincronizarVendasMarketplaces('historical')}}>Conciliar últimos 30 dias</Button>
            {reconciliation&&<div className="mt-3 grid gap-2 sm:grid-cols-2">
              {([['Mercado Livre',reconciliation.mercadoLivre],['Amazon',reconciliation.amazon]] as const).map(([name,result])=><div key={name} className="rounded-md border p-3 bg-white text-xs">
                <strong>{name}</strong>
                {result?<><p>{result.externalOrders} pedidos consultados · {result.registeredOrders} registrados · {result.missingOrders} pendentes</p>
                  <p>Valor informado pelo canal: {result.externalTotal.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</p>
                  <p>Valor dos pedidos correspondentes no ERP: {result.registeredTotal.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</p>
                  <p>{result.valueDifferences} divergência(s) de valor · {result.unknownExternalTotal} sem valor informado</p>
                  {result.localPeriodTotal!==null&&<><p>Faturamento bruto total do ERP no período: {result.localPeriodTotal.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</p>
                    <p>{result.localOnlyOrders} pedidos apenas no ERP: {result.localOnlyTotal.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}. Conferir cancelamento, devolução ou ausência na consulta.</p></>}
                  {result.completeSource===false&&<p role="alert">Fonte incompleta. Não considerar a conciliação fechada.</p>}
                  <p>{result.historicalStockReview} registro(s) sem baixa de estoque comprovada.</p>
                </>:<p>Canal não consultado. Verifique a conexão e repita a consulta.</p>}
              </div>)}
            </div>}
            <Button type="button" variant="outline" size="sm" className="mt-3 ml-2 bg-white" disabled={financialLoading||marketplaceSalesSyncing} onClick={()=>void consultarFinanceiro()}>
              {financialLoading?'Consultando financeiro…':'Consultar cobranças e transações'}
            </Button>
            {financialError&&<p role="alert" className="text-xs text-red-700 mt-2">{financialError}</p>}
            {financial&&<div className="mt-3 space-y-2">
              <p className="text-xs font-semibold">Movimentações informadas pelos canais · últimos 30 dias · somente pedidos já registrados no ERP</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-md border p-3 bg-white text-xs">
                  <strong>Mercado Livre — cobranças e bonificações</strong>
                  {financial.mercadoLivre.data?<><p>{financial.mercadoLivre.data.ordersReported}/{financial.mercadoLivre.data.ordersRequested} pedidos com relatório · {financial.mercadoLivre.data.complete?'cobertura dos pedidos consultados':'consulta parcial'}</p>
                    {Object.entries(financial.mercadoLivre.data.byType).map(([type,entry])=><p key={type}>{type}: {moneyCents(entry.amountCents)} ({entry.count} registros)</p>)}
                    <p>Registros não interpretados: {financial.mercadoLivre.data.invalid}. Cobranças não representam repasse líquido.</p></>:<p role="alert">{financial.mercadoLivre.error}</p>}
                </div>
                <div className="rounded-md border p-3 bg-white text-xs">
                  <strong>Amazon — movimentos financeiros por situação</strong>
                  {financial.amazon.data?<><p>{financial.amazon.data.ordersReported}/{financial.amazon.data.ordersRequested} pedidos com transações · {financial.amazon.data.complete?'cobertura dos pedidos consultados':'consulta parcial'}</p>
                    {Object.entries(financial.amazon.data.byStatus).map(([status,entry])=><p key={status}>{status}: {moneyCents(entry.amountCents)} ({entry.count} transações)</p>)}
                    <p>Transações sem vínculo com pedidos do período: {financial.amazon.data.withoutLocalOrder}. A Amazon pode demorar 48h para informar movimentos.</p></>:<p role="alert">{financial.amazon.error}</p>}
                </div>
              </div>
              <p className="text-xs text-amber-900">Consulta de auditoria: não altera vendas, notas ou estoque. Para conciliar depósitos bancários, use os demonstrativos de repasse dos canais.</p>
            </div>}
            <div className="mt-3 space-y-2">
              {autoSync && !autoSync.stockWritesEnabled && <p role="alert" className="rounded-lg border border-amber-400 bg-amber-50 p-3 text-xs font-semibold text-amber-950">
                Proteção ativa: o sistema não envia quantidades ao Mercado Livre/Amazon nem reativa anúncios automaticamente.
                Confira e pause manualmente os anúncios que ainda anunciam produtos sem estoque nos marketplaces.
                Os pedidos continuam sendo importados para o Hub quando identificados com segurança.
              </p>}
              <p className="text-xs text-blue-800">
                <strong>Consulta a cada 30 min com painel aberto · Segurança diária (6h, Brasília)</strong>
                {autoSync?.status?.lastFinishedAt
                  ? ' · Última execução: '+new Date(autoSync.status.lastFinishedAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})
                  : ' · Aguardando primeira execução'}
                {autoSync?.status?.status==='running'?' · Em andamento':''}
              </p>
              {autoSync?.status?.lastFinishedAt&&<p className="text-xs text-blue-800">
                Última execução: {autoSync.status.lastSalesImported} pedido(s) novo(s),
                {' '}{autoSync.status.lastMlUpdated} ajuste(s) de estoque ML,
                {' '}{autoSync.status.lastMlActivated||0} reativação(ões) de anúncios ML,
                {' '}{autoSync.status.lastLocalPublished||0} produto(s) publicado(s) na vitrine,
                {' '}{autoSync.status.lastLocalHidden||0} ocultado(s) por falta de estoque,
                {' '}{autoSync.status.lastAmazonUpdated} envio(s) Amazon.
              </p>}
              {autoSync?.status?.status==='partial'&&
                <p className="text-xs font-medium text-amber-800">Existem pendências de sincronização nos canais.</p>}
              {autoSync?.issues?.some(issue=>issue.channel==='mercadolivre'&&issue.category==='permission')&&
                <p className="text-xs font-semibold text-amber-900">
                  Mercado Livre: leitura conectada, mas alterações de anúncios foram recusadas (HTTP 403).
                  Confira Publicação e sincronização com leitura e escrita no DevCenter,
                  reconecte a conta vendedora e revalide uma única publicação.
                </p>}
              {autoSync?.issues?.length?(
                <details className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-amber-950">
                  <summary className="cursor-pointer text-xs font-semibold">
                    {autoSync.issues.length} pendência(s) recentes de estoque — ver detalhes
                  </summary>
                  <div className="mt-2 space-y-2">
                    {autoSync.issues.map((issue,index)=><div key={issue.channel+'-'+issue.title+'-'+index}
                      className="rounded border bg-background p-2 text-xs">
                      <strong>{issue.channel==='mercadolivre'?'Mercado Livre':'Amazon'}: {issue.title}</strong>
                      <p className="break-words">{issue.error}</p>
                      {issue.category==='permission'&&<p className="mt-1 font-semibold">Confira permissões de escrita para Publicações nas configurações do aplicativo Mercado Livre; salve e clique em Reconectar Mercado Livre. O acesso de leitura não basta para alterar estoque.</p>}
                      {issue.category==='blocked_status'&&<p className="mt-1 font-semibold">Item encerrado ou moderado: regularize no Mercado Livre. O sistema não vai forçar a reativação.</p>}
                      {issue.category==='variant_mapping'&&<p className="mt-1 font-semibold">Anúncio com vários SKUs: vincular variation_id antes de enviar estoque.</p>}
                    </div>)}
                  </div>
                </details>
              ):null}
            </div>
          </div>
        </CardContent>
      </Card>

      <SkuReconciliationAudit />

      <Card className={mercadoLivre?.connected ? 'border-green-300' : 'border-amber-300'}>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Mercado Livre</CardTitle>
              <CardDescription>
                Sincronize os anúncios, revise os produtos e escolha o que aparece para os clientes.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={mercadoLivre?.connected ? 'default' : 'secondary'}>
                {mercadoLivre?.connected ? 'Consulta funcionando' : 'Pendente'}
              </Badge>
              {mercadoLivre?.connected && (
                <Button
                  size="sm"
                  onClick={sincronizarMercadoLivre}
                  disabled={mlSyncing}
                >
                  <RefreshCw className={`size-4 ${mlSyncing ? 'animate-spin' : ''}`} />
                  {mlSyncing ? 'Sincronizando...' : 'Sincronizar catálogo'}
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 text-sm">
          {mercadoLivre?.connected && (
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="font-medium">Conta vendedora: {mercadoLivre.sellerId}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Novos anúncios entram no catálogo como <strong>ocultos</strong>. Use “Publicar”
                somente nos itens que devem aparecer na loja e na vitrine pública.
              </p>
              {mercadoLivre.lastSync && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Última sincronização:{' '}
                  {format(
                    parseISO(mercadoLivre.lastSync),
                    "dd/MM/yyyy 'às' HH:mm",
                    { locale: ptBR }
                  )}
                </p>
              )}
            </div>
          )}

          {mercadoLivre?.tokenExpired && (
            <p className="text-amber-700">
              O token expirou. A integração tentará renovar automaticamente antes da próxima consulta.
            </p>
          )}
          {!mercadoLivre?.configured && (
            <p className="text-amber-700">
              Configure as variáveis do Mercado Livre na Vercel para habilitar a conexão.
            </p>
          )}
          {mercadoLivre && !mercadoLivre.databaseReady && (
            <p className="text-amber-700">
              {mercadoLivre.error || 'Banco da integração indisponível.'}
            </p>
          )}
          {!mercadoLivre && !loading && (
            <p className="text-amber-700">
              Não foi possível consultar o status da integração.
            </p>
          )}
          {mercadoLivre?.configured &&
            mercadoLivre.databaseReady &&
            !mercadoLivre.connected &&
            mercadoLivre.error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">
                <p className="font-medium">
                  Não foi possível validar o Mercado Livre.
                </p>
                <p className="mt-1 text-xs">{mercadoLivre.error}</p>
              </div>
            )}
          {mercadoLivre?.configured &&
            mercadoLivre.databaseReady &&
            !mercadoLivre.connected &&
            !mercadoLivre.error && (
              <p className="text-muted-foreground">
                Aplicação configurada. Falta autorizar a conta vendedora.
              </p>
            )}

          {typeof window !== 'undefined' &&
            new URLSearchParams(window.location.search).get('ml') === 'error' && (
              <p className="text-red-700">
                {mercadoLivreOAuthErrorMessage(
                  new URLSearchParams(window.location.search).get('ml_code'),
                  new URLSearchParams(window.location.search).get('ml_detail')
                )}
              </p>
            )}

          {mercadoLivre?.configured && mercadoLivre.databaseReady ? (
            <Button asChild variant={mercadoLivre.connected ? 'outline' : 'default'}>
              <a href="/api/integracoes/mercado-livre/conectar">
                {mercadoLivre.connected
                  ? 'Reconectar Mercado Livre'
                  : 'Conectar Mercado Livre'}
              </a>
            </Button>
          ) : (
            <Button disabled>Conectar Mercado Livre</Button>
          )}

          {mercadoLivre?.connected && (
            <div className="space-y-3 border-t pt-4">
              {mlStockMismatches && mlStockMismatches.total>0 && (
                <details className="rounded-lg border border-amber-300 bg-amber-50/50 p-3" id="divergencias-ml">
                  <summary className="cursor-pointer text-sm font-semibold text-amber-900">
                    {mlStockMismatches.total} divergência(s) de estoque: Mercado Livre anuncia quantidade, ERP registra zero
                  </summary>
                  <p className="mt-2 text-xs text-amber-900">
                    Não é seguro importar automaticamente o saldo anunciado como estoque físico.
                    Confira a quantidade real de cada item abaixo. Ao salvar, a Matilha Prado
                    publica na vitrine se o saldo for positivo; a reativação do anúncio externo
                    depende da permissão de escrita do Mercado Livre.
                  </p>
                  <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
                    {mlStockMismatches.items.map(product=>(
                      <div key={product.id} className="flex flex-wrap items-center gap-2 rounded-lg border bg-background p-2 text-xs">
                        <div className="min-w-[180px] flex-1">
                          <p className="font-semibold">{product.nome}</p>
                          <p className="text-muted-foreground">{product.mlItemId} · SKU: {product.sku||'Não informado'}</p>
                          <p>ERP: <strong>{product.estoque}</strong> · Anunciado ML: <strong>{product.estoqueMercadoLivre}</strong></p>
                        </div>
                        {stockSelected===product.id?(
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="space-y-1">
                              <span className="block">Quantidade física conferida</span>
                              <Input type="number" min={0} max={100000} step={1}
                                className="h-9 w-32" autoFocus value={stockDraft}
                                onChange={e=>setStockDraft(e.target.value)}
                                placeholder="Ex.: 3"/>
                            </label>
                            <Button size="sm" disabled={stockSaving||!/^\d+$/.test(stockDraft)}
                              onClick={()=>void confirmarEstoqueFisico(product)}>
                              {stockSaving?'Salvando...':'Confirmar saldo'}
                            </Button>
                            <Button size="sm" variant="outline" disabled={stockSaving}
                              onClick={()=>{setStockSelected(null);setStockDraft('')}}>Cancelar</Button>
                          </div>
                        ):(
                          <Button size="sm" variant="outline"
                            onClick={()=>{setStockSelected(product.id);setStockDraft('')}}>
                            Conferir estoque
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </details>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold">
                    Anúncios da conta ({mlItems?.total ?? '…'})
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Imagem, preço e estoque vêm do Mercado Livre.
                  </p>
                </div>
                {mlItems?.items.some((item) => item.imported) && (
                  <div className="flex gap-2 text-xs">
                    <Badge variant="outline">
                      {mlItems.items.filter((item) => item.imported).length} importado(s)
                    </Badge>
                    <Badge variant="outline" className="border-green-200 bg-green-50 text-green-700">
                      {mlItems.items.filter((item) => item.published).length} publicado(s)
                    </Badge>
                  </div>
                )}
              </div>

              <p className="text-xs text-muted-foreground">
                A situação do anúncio é informada pelo Mercado Livre. Publicar/Ocultar
                controla apenas a loja Matilha Prado; a regra de estoque automático será
                reaplicada no próximo ciclo.
              </p>
              {mlLoading && (
                <p className="text-muted-foreground">Carregando anúncios...</p>
              )}
              {mlError && (
                <p role="alert" className="text-red-700">
                  {mlError}
                </p>
              )}
              {!mlLoading && !mlError && mlItems?.items.length === 0 && (
                <p className="text-muted-foreground">
                  Nenhum anúncio encontrado nesta conta.
                </p>
              )}

              <div className="grid gap-3 lg:grid-cols-2">
                {groupMarketplaceListings(mlItems?.items || []).map((group,index) => (
                  <div key={'ml-group-'+index} className="min-w-0 space-y-2 rounded-xl border border-muted p-2">
                    {group.items.length>1 && <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm">
                      <strong>{group.title}</strong>
                      <Badge variant="outline">{group.items.length} opções de cor/tamanho</Badge>
                    </div>}
                    {group.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex min-w-0 gap-3 rounded-xl border bg-background p-3"
                  >
                    <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                      {item.thumbnail ? (
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <Package className="size-8 text-muted-foreground/35" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 font-medium leading-snug">
                            {item.title}
                          </p>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {item.id} · No Mercado Livre: {item.quantity} · Estoque ERP: {item.localStock??'não vinculado'}
                            {group.items.length>1 && ' · '+[item.colorLabel,item.sizeLabel].filter(Boolean).join(' / ')}
                          </p>
                        </div>
                        <strong className="shrink-0 text-sm">
                          {item.price == null
                            ? 'Preço indisponível'
                            : new Intl.NumberFormat('pt-BR', {
                                style: 'currency',
                                currency: item.currency,
                              }).format(item.price)}
                        </strong>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge variant="secondary" className="text-[10px]">
                          {item.status}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={
                            item.imported
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'text-muted-foreground'
                          }
                        >
                          {item.imported ? 'Importado' : 'Aguardando sync'}
                        </Badge>
                        {item.imported && item.quantity>0 && (item.localStock??0)===0 && (
                          <Badge variant="outline" className="border-amber-300 text-amber-800 text-[10px]">
                            ML: {item.quantity} · ERP: zero — conferir estoque
                          </Badge>
                        )}
                        {item.imported && item.status==='paused' && (item.localStock||0)>0 && (
                          <Badge variant="outline" className="border-amber-300 text-amber-800 text-[10px]">
                            Aguardando reativação no ML
                          </Badge>
                        )}
                        {item.imported && (
                          <Badge
                            variant="outline"
                            className={
                              item.published
                                ? 'border-green-200 bg-green-50 text-green-700'
                                : 'border-slate-200 bg-slate-50 text-slate-600'
                            }
                          >
                            {item.published ? 'Na vitrine' : 'Oculto na vitrine'}
                          </Badge>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        {item.imported && item.productId && (
                          <Button
                            size="sm"
                            variant={item.published ? 'outline' : 'default'}
                            disabled={mlPublishingId === item.id || (!item.published && (item.localStock??0)<=0)}
                            onClick={() =>
                              alterarPublicacaoMercadoLivre(item, !item.published)
                            }
                          >
                            {item.published ? (
                              <EyeOff className="size-3.5" />
                            ) : (
                              <Eye className="size-3.5" />
                            )}
                            {item.published ? 'Ocultar da vitrine' : 'Publicar na vitrine'}
                          </Button>
                        )}

                        {item.permalink && (
                          <Button asChild size="sm" variant="ghost">
                            <a
                              href={item.permalink}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Ver no Mercado Livre
                            </a>
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                    ))}
                  </div>
                ))}
              </div>

              {mlItems && mlItems.total > 20 && (
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={mlPage === 1 || mlLoading}
                    onClick={() => setMlPage((page) => page - 1)}
                  >
                    Anterior
                  </Button>
                  <span>
                    Página {mlPage} de {Math.ceil(mlItems.total / 20)}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={
                      mlPage >= Math.ceil(mlItems.total / 20) || mlLoading
                    }
                    onClick={() => setMlPage((page) => page + 1)}
                  >
                    Próxima
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className={amazon?.connected ? 'border-green-300' : 'border-amber-300'}>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Amazon</CardTitle>
              <CardDescription>
                Selling Partner API · Amazon Brasil
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={amazon?.connected ? 'default' : 'secondary'}>
                {amazon?.connected ? 'Conectado' : 'Pendente'}
              </Badge>
              {amazon?.connected && (
                <Button
                  size="sm"
                  onClick={sincronizarAmazon}
                  disabled={amazonSyncing}
                >
                  <RefreshCw
                    className={`size-4 ${amazonSyncing ? 'animate-spin' : ''}`}
                  />
                  {amazonSyncing ? 'Sincronizando...' : 'Sincronizar catálogo'}
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 text-sm">
          {amazon?.connected && (
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="font-medium">
                Conta vendedora: {amazon.sellerId}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Marketplace Brasil: {amazon.marketplaceId}. Produtos novos entram
                como <strong>ocultos</strong> até você publicar.
              </p>
              {amazon.lastSync && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Última sincronização:{' '}
                  {format(parseISO(amazon.lastSync), "dd/MM/yyyy 'às' HH:mm", {
                    locale: ptBR,
                  })}
                </p>
              )}
            </div>
          )}

          {amazon && !amazon.configured && (
            <p className="text-amber-700">
              {amazon.error ||
                'Configure as variáveis da Amazon SP-API na Vercel.'}
            </p>
          )}

          {amazon?.configured && !amazon.connected && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">
              <p className="font-medium">Não foi possível validar a Amazon.</p>
              <p className="mt-1 text-xs">
                {amazon.error ||
                  'Confira Client ID, Client Secret, Refresh Token, Seller ID e a função Product Listing.'}
              </p>
            </div>
          )}

          {!amazon && !loading && (
            <p className="text-amber-700">
              Não foi possível consultar o status da integração Amazon.
            </p>
          )}

          {amazon?.connected && (
            <div className="space-y-3 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold">
                    Anúncios Amazon ({amazonItems?.total ?? '…'})
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    SKU, ASIN, preço, estoque e imagem vêm da SP-API.
                  </p>
                </div>
                {amazonItems?.items.some((item) => item.imported) && (
                  <div className="flex gap-2 text-xs">
                    <Badge variant="outline">
                      {amazonItems.items.filter((item) => item.imported).length}{' '}
                      importado(s)
                    </Badge>
                    <Badge
                      variant="outline"
                      className="border-green-200 bg-green-50 text-green-700"
                    >
                      {
                        amazonItems.items.filter((item) => item.published)
                          .length
                      }{' '}
                      publicado(s)
                    </Badge>
                  </div>
                )}
              </div>

              {amazonLoading && (
                <p className="text-muted-foreground">
                  Carregando anúncios da Amazon...
                </p>
              )}

              {amazonError && (
                <p role="alert" className="text-red-700">
                  {amazonError}
                </p>
              )}

              {!amazonLoading &&
                !amazonError &&
                amazonItems?.items.length === 0 && (
                  <p className="text-muted-foreground">
                    Nenhum anúncio encontrado nesta conta Amazon.
                  </p>
                )}

              <div className="grid gap-3 lg:grid-cols-2">
                {groupMarketplaceListings(amazonItems?.items || []).map((group,index) => (
                  <div key={'amazon-group-'+index} className="min-w-0 space-y-2 rounded-xl border border-muted p-2">
                    {group.items.length>1 && <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm">
                      <strong>{group.title}</strong>
                      <Badge variant="outline">{group.items.length} opções de cor/tamanho</Badge>
                    </div>}
                    {group.items.map((item) => (
                  <div
                    key={`${item.asin || 'sem-asin'}-${item.sku}`}
                    className="flex min-w-0 gap-3 rounded-xl border bg-background p-3"
                  >
                    <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <Package className="size-8 text-muted-foreground/35" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 font-medium leading-snug">
                            {item.title}
                          </p>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            SKU: {item.sku}
                            {item.asin ? ` · ASIN: ${item.asin}` : ''}
                            {' · '}Na Amazon: {item.quantity} · Estoque ERP: {item.localStock??'não vinculado'}
                            {group.items.length>1 && ' · '+[item.colorLabel,item.sizeLabel].filter(Boolean).join(' / ')}
                          </p>
                        </div>
                        <strong className="shrink-0 text-sm">
                          {item.price == null
                            ? 'Preço indisponível'
                            : new Intl.NumberFormat('pt-BR', {
                                style: 'currency',
                                currency: item.currency || 'BRL',
                              }).format(item.price)}
                        </strong>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(item.status.length ? item.status : ['SEM STATUS']).map(
                          (status) => (
                            <Badge
                              key={status}
                              variant="secondary"
                              className="text-[10px]"
                            >
                              {status}
                            </Badge>
                          )
                        )}
                        <Badge
                          variant="outline"
                          className={
                            item.imported
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'text-muted-foreground'
                          }
                        >
                          {item.imported ? 'Importado' : 'Aguardando sync'}
                        </Badge>
                        {item.imported && (
                          <Badge
                            variant="outline"
                            className={
                              item.published
                                ? 'border-green-200 bg-green-50 text-green-700'
                                : 'border-slate-200 bg-slate-50 text-slate-600'
                            }
                          >
                            {item.published ? 'Publicado' : 'Oculto'}
                          </Badge>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        {item.imported && item.productId && (
                          <Button
                            size="sm"
                            variant={item.published ? 'outline' : 'default'}
                            disabled={amazonPublishingId === item.sku}
                            onClick={() =>
                              alterarPublicacaoAmazon(item, !item.published)
                            }
                          >
                            {item.published ? (
                              <EyeOff className="size-3.5" />
                            ) : (
                              <Eye className="size-3.5" />
                            )}
                            {item.published ? 'Ocultar' : 'Publicar'}
                          </Button>
                        )}

                        {item.asin && (
                          <Button asChild size="sm" variant="ghost">
                            <a
                              href={`https://www.amazon.com.br/dp/${encodeURIComponent(
                                item.asin
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Ver na Amazon
                            </a>
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                    ))}
                  </div>
                ))}
              </div>

              {amazonItems && amazonItems.total > 20 && (
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={amazonPage === 1 || amazonLoading}
                    onClick={() => setAmazonPage((page) => page - 1)}
                  >
                    Anterior
                  </Button>
                  <span>
                    Página {amazonPage} de{' '}
                    {Math.ceil(amazonItems.total / 20)}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={
                      amazonPage >= Math.ceil(amazonItems.total / 20) ||
                      amazonLoading
                    }
                    onClick={() => setAmazonPage((page) => page + 1)}
                  >
                    Próxima
                  </Button>
                </div>
              )}

              {amazonItems?.truncated && (
                <p className="text-xs text-amber-700">
                  Foram carregados os primeiros 500 anúncios. Catálogos maiores
                  serão paginados em uma próxima evolução.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-primary/20">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold">ERP Matilha Prado</p>
            <p className="mt-1 text-xs text-muted-foreground">Cadastros, pagamentos e estoque centralizados no ERP próprio. Marketplaces sincronizados por APIs independentes.</p>
          </div>
          <Badge variant="outline">Base própria</Badge>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className={pagamentoPronto ? 'border-green-300' : 'border-amber-300'}>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-lg bg-blue-100 flex items-center justify-center">
                  <CreditCard className="size-5 text-blue-600" />
                </div>
                <div>
                  <CardTitle className="text-base">Mercado Pago</CardTitle>
                  <CardDescription className="text-xs">
                    Checkout Transparente
                  </CardDescription>
                </div>
              </div>
              <Badge variant={pagamentoPronto ? 'default' : 'secondary'}>
                {pagamentoPronto ? (
                  <>
                    <CheckCircle2 className="size-3 mr-1" /> Ativo
                  </>
                ) : (
                  <>
                    <XCircle className="size-3 mr-1" /> Incompleto
                  </>
                )}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-muted-foreground">
            {pagamentoPronto ? (
              <>
                <p className="flex items-center gap-1.5 text-green-700">
                  <ShieldCheck className="size-3.5" />
                  Access Token e Public Key configurados.
                </p>
                <p>
                  PIX, cartão e boleto usam o Checkout Transparente dentro do
                  portal.
                </p>
                {!estado.pagamento?.webhookSecretConfigurado && (
                  <p className="flex items-start gap-1.5 text-amber-700">
                    <AlertCircle className="size-3.5 mt-0.5 shrink-0" />
                    Falta configurar o segredo do webhook para concluir a
                    confirmação automática dos pagamentos.
                  </p>
                )}
              </>
            ) : (
              <p>
                Abra a aba &quot;Pagamentos&quot;. O sistema precisa do Access
                Token, Public Key e da integração ativada para cobrar de verdade.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className={motoboyAtivo ? 'border-green-300' : ''}>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-lg bg-orange-100 flex items-center justify-center">
                  <Bike className="size-5 text-orange-600" />
                </div>
                <div>
                  <CardTitle className="text-base">
                    Motoboy Matilha Prado
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Entrega própria
                  </CardDescription>
                </div>
              </div>
              <Badge variant={motoboyAtivo ? 'default' : 'secondary'}>
                {motoboyAtivo ? (
                  <>
                    <CheckCircle2 className="size-3 mr-1" /> Ativo
                  </>
                ) : (
                  <>
                    <XCircle className="size-3 mr-1" /> Inativo
                  </>
                )}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-1 text-xs text-muted-foreground">
            <p>Entrega por região de São Paulo, calculada pelo CEP.</p>
            {MOTOBOY_REGIOES.map(regiao => <p key={regiao.id}>{regiao.nome}: <strong className="text-foreground">{regiao.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong></p>)}
            <p>Consulte a disponibilidade pelo CEP no checkout.</p>
            <p className="text-amber-700">
              Correios/Sedex desativado para novos pedidos.
            </p>
          </CardContent>
        </Card>
      </div>

      {estado.outras.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Outras integrações ativas</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {estado.outras.map((i) => (
              <div
                key={i.id}
                className="flex items-center justify-between p-2 border rounded-lg"
              >
                <div className="flex items-center gap-2">
                  <Plug className="size-4 text-muted-foreground" />
                  <span className="text-sm font-medium capitalize">
                    {i.plataforma.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {i.ultimaSync && (
                    <span className="text-xs text-muted-foreground">
                      Última sync:{' '}
                      {format(parseISO(i.ultimaSync), "dd/MM/yyyy 'às' HH:mm", {
                        locale: ptBR,
                      })}
                    </span>
                  )}
                  <Badge variant={i.ativo ? 'default' : 'secondary'}>
                    {i.ativo ? 'Ativo' : 'Inativo'}
                  </Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {loading && (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground text-sm">
            Carregando integrações...
          </CardContent>
        </Card>
      )}
    </div>
  )
}
