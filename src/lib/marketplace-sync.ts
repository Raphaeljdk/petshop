import { db } from '@/lib/db'
import { mercadoLivreAccessToken } from '@/lib/mercado-livre'
import {
  amazonOrderItems,
  amazonOrdersUpdatedSince,
  AmazonSpApiError,
} from '@/lib/amazon-sp-api'
import { registerMarketplaceSale } from '@/lib/marketplace-sales'

type MlOrderItem = {
  item?: {
    id?: string
    title?: string
    seller_sku?: string | null
    seller_custom_field?: string | null
  }
  seller_sku?: string | null
  quantity?: number
  unit_price?: number
}

type MlOrder = {
  seller?: {id?: number|string}
  id?: number | string
  status?: string
  date_created?: string
  date_last_updated?: string
  total_amount?: number
  buyer?: {
    first_name?: string | null
    last_name?: string | null
    billing_info?: { id?: string | number | null } | null
  }
  order_items?: MlOrderItem[]
}

type MlSearchResponse = {
  results?: MlOrder[]
  paging?: { total?: number; offset?: number; limit?: number }
}

type MlBillingResponse = {
  buyer?: {
    billing_info?: {
      name?: string | null
      last_name?: string | null
      identification?: {
        type?: string | null
        number?: string | null
      } | null
    } | null
  } | null
}

const DAY_MS = 24 * 60 * 60 * 1000
function lookback(lastSync?: Date | null, backfill = false) {
  const now = Date.now()
  const oldest = now - 30 * DAY_MS
  if (backfill || !lastSync) return new Date(oldest)
  return new Date(Math.max(oldest, lastSync.getTime() - 6 * 60 * 60 * 1000))
}
type ExternalOrder = {id:string;total:number}
async function reconcile(channel:'mercadolivre'|'amazon', orders:ExternalOrder[],period?:{since:Date;until:Date;complete:boolean}) {
  const unique = new Map(orders.map(order=>[order.id,order]))
  const entries = [...unique.values()]
  const totals = {externalOrders:entries.length,registeredOrders:0,missingOrders:0,externalTotal:0,registeredTotal:0,unknownExternalTotal:0,valueDifferences:0,historicalStockReview:0}
  for(let offset=0;offset<entries.length;offset+=200){
    const batch=entries.slice(offset,offset+200)
    const local=await db.venda.findMany({where:{marketplaceOrderId:{in:batch.map(o=>channel+':'+o.id)}},select:{marketplaceOrderId:true,total:true,status:true,marketplaceStockAppliedAt:true}})
    const byId=new Map(local.map(row=>[row.marketplaceOrderId,row]))
    for(const order of batch){
      const externalCents=Math.round(order.total*100)
      if(externalCents>0)totals.externalTotal+=externalCents
      else totals.unknownExternalTotal++
      const row=byId.get(channel+':'+order.id)
      if(!row||row.status!=='concluida'){totals.missingOrders++;continue}
      totals.registeredOrders++
      const localCents=Math.round(row.total*100)
      totals.registeredTotal+=localCents
      if(externalCents>0&&externalCents!==localCents)totals.valueDifferences++
      if(!row.marketplaceStockAppliedAt)totals.historicalStockReview++
    }
  }
  // ERP total is independent of the matching external set: a local-only order
  // may have been cancelled/refunded or may indicate an incomplete source query.
  let localOnlyOrders=0,localOnlyCents=0,localPeriodCents=0
  if(period){
    const localPeriod=await db.venda.findMany({where:{createdAt:{gte:period.since,lte:period.until},status:'concluida',
      marketplaceOrderId:{startsWith:channel+':'}},select:{marketplaceOrderId:true,total:true}})
    for(const row of localPeriod){
      const amount=Math.round(row.total*100)
      localPeriodCents+=amount
      if(!unique.has(String(row.marketplaceOrderId).slice(channel.length+1))){localOnlyOrders++;localOnlyCents+=amount}
    }
  }
  return {...totals,externalTotal:totals.externalTotal/100,registeredTotal:totals.registeredTotal/100,
    localOnlyOrders,localOnlyTotal:localOnlyCents/100,localPeriodTotal:period?localPeriodCents/100:null,
    completeSource:period?.complete??null}
}
function historical(createdAt:Date, started:Date) {
  return createdAt.getTime()<=started.getTime()-2*DAY_MS
}

async function mlJson<T>(url: URL | string, token: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(
      `Mercado Livre respondeu HTTP ${response.status}${
        payload?.message ? `: ${payload.message}` : ''
      }`
    )
  }
  return payload as T
}

async function mercadoLivreBuyer(
  orderId: string,
  token: string
): Promise<{ name: string | null; document: string | null }> {
  try {
    const order = await mlJson<MlOrder>(
      `https://api.mercadolibre.com/orders/${encodeURIComponent(orderId)}`,
      token
    )
    const billingId = order.buyer?.billing_info?.id
    const fallbackName = [order.buyer?.first_name, order.buyer?.last_name]
      .filter(Boolean)
      .join(' ')
      .trim()

    if (!billingId) {
      return { name: fallbackName || null, document: null }
    }

    const billing = await mlJson<MlBillingResponse>(
      `https://api.mercadolibre.com/orders/billing-info/MLB/${encodeURIComponent(
        String(billingId)
      )}`,
      token
    )
    const info = billing.buyer?.billing_info
    const name = [info?.name, info?.last_name].filter(Boolean).join(' ').trim()
    const document = info?.identification?.number?.replace(/\D/g, '') || null

    return {
      name: name || fallbackName || null,
      document,
    }
  } catch (error) {
    console.error('[marketplace-sync] billing Mercado Livre indisponível:', orderId, error)
    return { name: null, document: null }
  }
}

async function syncMercadoLivre(backfill=false) {
  const started = new Date()
  const integration = await db.integracao.findUnique({
    where: { id: 'mercado-livre-orders' },
    select: { ultimaSync: true },
  })
  const since = lookback(integration?.ultimaSync,backfill)
  const { token, sellerId } = await mercadoLivreAccessToken()
  const orders: MlOrder[] = []
  let offset = 0
  const limit = 50

  const seen = new Set<string>()
  while (true) {
    const url = new URL('https://api.mercadolibre.com/orders/search')
    url.searchParams.set('seller', sellerId)
    url.searchParams.set('order.status', 'paid')
    url.searchParams.set('order.date_last_updated.from', since.toISOString())
    url.searchParams.set('sort', 'date_desc')
    url.searchParams.set('limit', String(limit))
    url.searchParams.set('offset', String(offset))

    const page = await mlJson<MlSearchResponse>(url, token)
    const rows = page.results || []
    const before=seen.size
    for(const order of rows){
      if(!order.id)continue
      const id=String(order.id)
      if(!seen.has(id)){seen.add(id);orders.push(order)}
    }
    const total = page.paging?.total
    offset += rows.length
    if(!rows.length){
      if(typeof total==='number'&&offset<total)throw new Error('Paginação ML incompleta; tente novamente.')
      break
    }
    if(typeof total==='number'?offset>=total:rows.length<limit)break
    if(seen.size===before)throw new Error('Paginação ML repetida; sincronização incompleta.')
    if(offset>=10000)throw new Error('Limite de segurança da paginação ML; intervalo precisa ser dividido.')
  }

  let created = 0
  let imported = 0
  const errors: string[] = []

  for (const order of orders) {
    if (!order.id || order.status !== 'paid') continue
    if(backfill&&(!order.date_created||!Number.isFinite(Date.parse(order.date_created)))){errors.push('Pedido ML sem data de criação válida: '+order.id);continue}
    if(backfill&&order.date_created&&new Date(order.date_created)<since)continue
    const orderId = String(order.id)
    try {
      if(Date.now()-started.getTime()>110_000){errors.push('Tempo de execução do canal excedido; repita a sincronização para continuar.');break}
      const existing=await db.venda.findUnique({where:{marketplaceOrderId:'mercadolivre:'+orderId},select:{id:true}})
      if(existing){imported++;continue}
      const buyer = await mercadoLivreBuyer(orderId, token)
      const createdAt=order.date_created?new Date(order.date_created):started
      const result = await registerMarketplaceSale({
        channel: 'mercadolivre',
        orderId,
        createdAt,
        historical:historical(createdAt,started),
        total: Math.max(0, Number(order.total_amount || 0)),
        buyerName: buyer.name,
        buyerDocument: buyer.document,
        items: (order.order_items || []).map((row) => ({
          externalProductId: row.item?.id || null,
          sku: row.seller_sku || row.item?.seller_sku || row.item?.seller_custom_field || null,
          title: row.item?.title || null,
          quantity: Math.max(1, Math.floor(Number(row.quantity || 1))),
          unitPrice: Math.max(0, Number(row.unit_price || 0)),
        })),
      })
      if (result.created) created += 1
      if (result.imported) imported += 1
      if (result.error) errors.push(`ML ${orderId}: ${result.error}`)
    } catch (error) {
      errors.push(
        `ML ${orderId}: ${error instanceof Error ? error.message : 'falha desconhecida'}`
      )
    }
  }

  await db.integracao.upsert({
    where: { id: 'mercado-livre-orders' },
    create: {
      id: 'mercado-livre-orders',
      plataforma: 'mercado_livre_orders',
      ativo: true,
      sellerId,
      domain: 'mercadolivre.com.br',
      ultimaSync: errors.length || backfill ? since : started,
    },
    update: {
      ativo: true,
      sellerId,
      ...(errors.length || backfill ? {} : { ultimaSync: started }),
    },
  })

  return {
    checked: orders.length,
    created,
    imported,
    reconciliation:await reconcile('mercadolivre',orders.filter(o=>o.id&&o.status==='paid'&&(!backfill||(o.date_created&&new Date(o.date_created)>=since&&new Date(o.date_created)<=started))).map(o=>({id:String(o.id),total:Number(o.total_amount||0)})),backfill?{since,until:started,complete:orders.every(o=>o.date_created&&Number.isFinite(Date.parse(o.date_created)))}:undefined),
    errors: errors.slice(0, 20),
  }
}

async function syncAmazon(backfill=false) {
  const started = new Date()
  const integration = await db.integracao.findUnique({
    where: { id: 'amazon-orders' },
    select: { ultimaSync: true },
  })
  const since = lookback(integration?.ultimaSync,backfill)
  const catalog = await amazonOrdersUpdatedSince(since)

  let created = 0
  let imported = 0
  const errors: string[] = []

  if(catalog.truncated)errors.push('Paginação Amazon incompleta; tente novamente.')
  for (const order of catalog.orders) {
    if(backfill&&!Number.isFinite(Date.parse(order.purchaseDate))){errors.push('Pedido Amazon sem data de compra válida: '+order.orderId);continue}
    if(backfill&&new Date(order.purchaseDate)<since)continue
    try {
      if(Date.now()-started.getTime()>110_000){errors.push('Tempo de execução do canal excedido; repita a sincronização para continuar.');break}
      const existing=await db.venda.findUnique({where:{marketplaceOrderId:'amazon:'+order.orderId},select:{id:true}})
      if(existing){imported++;continue}
      const items = await amazonOrderItems(order.orderId)
      const createdAt=new Date(order.purchaseDate)
      const result = await registerMarketplaceSale({
        channel: 'amazon',
        orderId: order.orderId,
        createdAt,
        historical:historical(createdAt,started),
        total: order.total,
        buyerName: order.buyerName,
        buyerDocument: null,
        items: items.map((item) => ({
          externalProductId: item.asin,
          sku: item.sellerSku,
          title: item.title,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
      })
      if (result.created) created += 1
      if (result.imported) imported += 1
      if (result.error) errors.push(`Amazon ${order.orderId}: ${result.error}`)
    } catch (error) {
      errors.push(
        `Amazon ${order.orderId}: ${error instanceof Error ? error.message : 'falha desconhecida'}`
      )
    }
  }

  await db.integracao.upsert({
    where: { id: 'amazon-orders' },
    create: {
      id: 'amazon-orders',
      plataforma: 'amazon_orders',
      ativo: true,
      sellerId: catalog.sellerId,
      domain: 'amazon.com.br',
      ultimaSync: errors.length || backfill ? since : started,
    },
    update: {
      ativo: true,
      sellerId: catalog.sellerId,
      ...(errors.length || backfill ? {} : { ultimaSync: started }),
    },
  })

  return {
    checked: catalog.orders.length,
    created,
    imported,
    reconciliation:await reconcile('amazon',catalog.orders.filter(o=>!backfill||new Date(o.purchaseDate)>=since).map(o=>({id:o.orderId,total:o.total})),backfill?{since,until:started,complete:!catalog.truncated&&catalog.orders.every(o=>Number.isFinite(Date.parse(o.purchaseDate)))}:undefined),
    errors: errors.slice(0, 20),
  }
}

export async function syncMarketplaceSalesToLocal(options:{backfill?:boolean}={}) {
  const result: {
    mercadoLivre?: Awaited<ReturnType<typeof syncMercadoLivre>>
    amazon?: Awaited<ReturnType<typeof syncAmazon>>
    mercadoLivreError?: string
    amazonError?: string
  } = {}

  try {
    result.mercadoLivre = await syncMercadoLivre(options.backfill)
  } catch (error) {
    result.mercadoLivreError =
      error instanceof Error ? error.message : 'Falha ao sincronizar vendas do Mercado Livre.'
  }

  try {
    result.amazon = await syncAmazon(options.backfill)
  } catch (error) {
    result.amazonError =
      error instanceof AmazonSpApiError || error instanceof Error
        ? error.message
        : 'Falha ao sincronizar vendas da Amazon.'
  }

  return result
}

export async function importMercadoLivreOrderById(orderId:string) {
 const {token,sellerId}=await mercadoLivreAccessToken()
 const order=await mlJson<MlOrder>('https://api.mercadolibre.com/orders/'+encodeURIComponent(orderId),token)
 if(String(order.seller?.id)!==String(sellerId)||String(order.id)!==orderId)throw Error('Pedido fora da conta conectada.')
 if(order.status!=='paid')return {created:false,ignored:true}
 const existing=await db.venda.findUnique({where:{marketplaceOrderId:'mercadolivre:'+orderId},select:{id:true}})
 if(existing)return {created:false,ignored:false}
 const buyer=await mercadoLivreBuyer(orderId,token)
 return registerMarketplaceSale({channel:'mercadolivre',orderId,createdAt:order.date_created?new Date(order.date_created):new Date(),total:Math.max(0,Number(order.total_amount||0)),buyerName:buyer.name,buyerDocument:buyer.document,items:(order.order_items||[]).map(row=>({externalProductId:row.item?.id||null,sku:row.seller_sku||row.item?.seller_sku||row.item?.seller_custom_field||null,title:row.item?.title||null,quantity:Math.max(1,Math.floor(Number(row.quantity||1))),unitPrice:Math.max(0,Number(row.unit_price||0))}))})
}
