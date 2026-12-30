import 'server-only'

import { createHash } from 'node:crypto'

const DEFAULT_ENDPOINT = 'https://sellingpartnerapi-na.amazon.com'
const DEFAULT_MARKETPLACE_ID = 'A2Q3Y263D00KWC'
const LWA_TOKEN_URL = 'https://api.amazon.com/auth/o2/token'
const ALLOWED_ENDPOINTS = new Set([
  'https://sellingpartnerapi-na.amazon.com',
  'https://sellingpartnerapi-eu.amazon.com',
  'https://sellingpartnerapi-fe.amazon.com',
])

export class AmazonSpApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 500
  ) {
    super(message)
    this.name = 'AmazonSpApiError'
  }
}

function env(...names: string[]) {
  for (const name of names) {
    const value = process.env[name]?.trim()
    if (value) return value
  }
  return ''
}

export function amazonSpApiConfigState() {
  const applicationId = env(
    'AMAZON_SP_API_APPLICATION_ID',
    'ID_do_aplicativo_API_SP_AMAZON',
    'ID_do_Aplicativo_API_SP_AMAZON'
  )
  const clientId = env(
    'AMAZON_SP_API_CLIENT_ID',
    'ID_do_cliente_API_SP_AMAZON',
    'ID_do_Cliente_API_SP_AMAZON'
  )
  const clientSecret = env('AMAZON_SP_API_CLIENT_SECRET')
  const refreshToken = env('AMAZON_SP_API_REFRESH_TOKEN')
  const sellerId = env(
    'AMAZON_SP_API_SELLER_ID',
    'ID_do_Vendedor_API_SP_AMAZON',
    'ID_do_vendedor_API_SP_AMAZON'
  )
  const marketplaceId =
    env(
      'AMAZON_SP_API_MARKETPLACE_ID',
      'ID_do_Mercado_da_API_AMAZON_SP',
      'ID do Mercado da API AMAZON_SP',
      'ID do Mercado da API AMAZON SP'
    ) || DEFAULT_MARKETPLACE_ID
  const endpoint = env('AMAZON_SP_API_ENDPOINT') || DEFAULT_ENDPOINT
  const encryptionKey = env('AMAZON_TOKEN_ENCRYPTION_KEY')

  const missing = [
    !clientId && 'AMAZON_SP_API_CLIENT_ID',
    !clientSecret && 'AMAZON_SP_API_CLIENT_SECRET',
    !refreshToken && 'AMAZON_SP_API_REFRESH_TOKEN',
    !sellerId && 'AMAZON_SP_API_SELLER_ID',
  ].filter(Boolean) as string[]

  const applicationIdUsedAsClientId =
    /^amzn1\.sp\.solution\./i.test(clientId)

  return {
    configured:
      missing.length === 0 &&
      ALLOWED_ENDPOINTS.has(endpoint) &&
      !applicationIdUsedAsClientId,
    missing,
    applicationId: applicationId || null,
    applicationIdUsedAsClientId,
    clientIdConfigured: Boolean(clientId),
    clientSecretConfigured: Boolean(clientSecret),
    refreshTokenConfigured: Boolean(refreshToken),
    sellerIdConfigured: Boolean(sellerId),
    encryptionKeyConfigured: Boolean(encryptionKey),
    sellerId: sellerId || null,
    marketplaceId,
    endpoint,
  }
}

export function amazonSpApiConfig() {
  const state = amazonSpApiConfigState()
  if (!state.configured) {
    if (state.applicationIdUsedAsClientId) {
      throw new AmazonSpApiError(
        'application_id_as_client_id',
        'O ID do aplicativo Amazon (amzn1.sp.solution...) foi colocado no campo de Client ID. Use o LWA Client ID exibido em LWA credentials.',
        503
      )
    }

    throw new AmazonSpApiError(
      'configuration_incomplete',
      state.missing.length
        ? `Configuração Amazon incompleta: ${state.missing.join(', ')}`
        : 'Endpoint Amazon SP-API inválido.',
      503
    )
  }

  return {
    clientId: env(
      'AMAZON_SP_API_CLIENT_ID',
      'ID_do_cliente_API_SP_AMAZON',
      'ID_do_Cliente_API_SP_AMAZON'
    ),
    clientSecret: env('AMAZON_SP_API_CLIENT_SECRET'),
    refreshToken: env('AMAZON_SP_API_REFRESH_TOKEN'),
    sellerId: state.sellerId!,
    marketplaceId: state.marketplaceId,
    endpoint: state.endpoint,
  }
}

let tokenCache:
  | { token: string; expiresAt: number; fingerprint: string }
  | null = null

function credentialFingerprint(clientId: string, refreshToken: string) {
  return createHash('sha256')
    .update(clientId)
    .update('\0')
    .update(refreshToken)
    .digest('hex')
}

function mapLwaError(code?: string) {
  if (code === 'invalid_client') {
    return new AmazonSpApiError(
      'invalid_client',
      'A Amazon rejeitou o LWA Client ID/Client Secret. Confirme em LWA credentials que os dois pertencem à mesma aplicação e ao mesmo ambiente (produção ou sandbox).',
      401
    )
  }
  if (code === 'invalid_grant') {
    return new AmazonSpApiError(
      'invalid_grant',
      'Refresh Token da Amazon inválido, expirado ou revogado.',
      401
    )
  }
  return new AmazonSpApiError(
    'lwa_auth_failed',
    'A Amazon recusou a autenticação LWA.',
    502
  )
}

export async function amazonAccessToken() {
  const config = amazonSpApiConfig()
  const fingerprint = credentialFingerprint(
    config.clientId,
    config.refreshToken
  )

  if (
    tokenCache &&
    tokenCache.fingerprint === fingerprint &&
    tokenCache.expiresAt > Date.now() + 60_000
  ) {
    return tokenCache.token
  }

  const response = await fetch(LWA_TOKEN_URL, {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: config.refreshToken,
      client_id: config.clientId,
      client_secret: config.clientSecret,
    }),
  })

  const payload = (await response.json().catch(() => null)) as
    | {
        access_token?: string
        expires_in?: number
        error?: string
      }
    | null

  if (!response.ok || !payload?.access_token) {
    throw mapLwaError(payload?.error)
  }

  const expiresIn = Number(payload.expires_in || 3600)
  tokenCache = {
    token: payload.access_token,
    expiresAt: Date.now() + Math.max(60, expiresIn) * 1000,
    fingerprint,
  }

  return payload.access_token
}

function amazonDate() {
  return new Date().toISOString().replace(/[:-]|\.\d{3}/g, '')
}

function safeAmazonMessage(value: unknown) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/Atzr\|[A-Za-z0-9._~+\/-]+/gi, '[token oculto]')
    .replace(/amzn1\.oa2-cs\.[A-Za-z0-9._~+\/-]+/gi, '[secret oculto]')
    .slice(0, 500)
}

function safeSpApiError(
  status: number,
  payload?: {
    errors?: Array<{ code?: string; message?: string; details?: string }>
  } | null
) {
  const amazonError = payload?.errors?.[0]
  const amazonCode = safeAmazonMessage(amazonError?.code)
  const amazonMessage = safeAmazonMessage(amazonError?.message)
  const detail = [amazonCode, amazonMessage].filter(Boolean).join(': ')

  if (status === 401) {
    return new AmazonSpApiError(
      'unauthorized',
      'Access Token Amazon inválido ou expirado.',
      401
    )
  }
  if (status === 403) {
    return new AmazonSpApiError(
      'forbidden',
      'A Amazon recusou esta operação. Para consultar listagens, a aplicação precisa de Inventário e rastreamento de pedidos ou Product Listing e deve ser autoautorizada novamente após qualquer alteração de função.',
      403
    )
  }
  if (status === 429) {
    return new AmazonSpApiError(
      'rate_limited',
      'A Amazon limitou temporariamente as consultas. Tente novamente em instantes.',
      429
    )
  }
  if (status === 400) {
    return new AmazonSpApiError(
      'bad_request',
      detail
        ? `A Amazon recusou a consulta: ${detail}`
        : 'A Amazon recusou a consulta (erro 400). Confira Seller ID/Merchant Token, Marketplace ID e os parâmetros da integração.',
      400
    )
  }

  return new AmazonSpApiError(
    `amazon_http_${status}`,
    detail
      ? `A Amazon SP-API respondeu com erro ${status}: ${detail}`
      : `A Amazon SP-API respondeu com erro ${status}.`,
    502
  )
}

async function amazonRequest<T>(
  pathname: string,
  init: RequestInit,
  params: Record<string, string> = {}
): Promise<T> {
  const config = amazonSpApiConfig()
  const token = await amazonAccessToken()
  const url = new URL(pathname, config.endpoint)

  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value)
  }

  const headers = new Headers(init.headers)
  headers.set('x-amz-access-token', token)
  headers.set('x-amz-date', amazonDate())
  headers.set(
    'user-agent',
    'MatilhaPrado/1.0 (Language=TypeScript; Platform=Vercel)'
  )
  headers.set('Accept', 'application/json')
  if (init.body) headers.set('Content-Type', 'application/json')

  const response = await fetch(url, {
    ...init,
    headers,
    cache: 'no-store',
  })

  const payload = (await response.json().catch(() => null)) as
    | T
    | {
        errors?: Array<{ code?: string; message?: string; details?: string }>
      }
    | null

  if (!response.ok) {
    throw safeSpApiError(
      response.status,
      payload as {
        errors?: Array<{ code?: string; message?: string; details?: string }>
      } | null
    )
  }

  return payload as T
}

async function amazonGet<T>(
  pathname: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<T> {
  const config = amazonSpApiConfig()
  const token = await amazonAccessToken()
  const url = new URL(pathname, config.endpoint)

  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value)
  }

  const response = await fetch(url, {
    signal,
    cache: 'no-store',
    headers: {
      'x-amz-access-token': token,
      'x-amz-date': amazonDate(),
      'user-agent':
        'MatilhaPrado/1.0 (Language=TypeScript; Platform=Vercel)',
    },
  })

  const payload = (await response.json().catch(() => null)) as
    | T
    | {
        errors?: Array<{ code?: string; message?: string; details?: string }>
      }
    | null

  if (!response.ok) {
    throw safeSpApiError(
      response.status,
      payload as {
        errors?: Array<{ code?: string; message?: string; details?: string }>
      } | null
    )
  }

  return payload as T
}

type AmazonSummary = {
  marketplaceId?: string
  asin?: string
  productType?: string
  conditionType?: string
  status?: string[]
  itemName?: string
  mainImage?: { link?: string }
}

type AmazonOffer = {
  marketplaceId?: string
  offerType?: string
  price?: { amount?: number | string; currency?: string }
}

type AmazonAvailability = {
  fulfillmentChannelCode?: string
  quantity?: number
}

type AmazonRawItem = {
  sku?: string
  summaries?: AmazonSummary[]
  attributes?: Record<string, unknown>
  offers?: AmazonOffer[]
  fulfillmentAvailability?: AmazonAvailability[]
  productTypes?: Array<{ marketplaceId?: string; productType?: string }>
}

type AmazonSearchResponse = {
  numberOfResults?: number
  items?: AmazonRawItem[]
  pagination?: {
    nextToken?: string
    previousToken?: string
  }
}

export type AmazonCatalogItem = {
  sku: string
  asin: string | null
  title: string
  price: number | null
  currency: string
  quantity: number
  status: string[]
  imageUrl: string | null
  productType: string | null
}

function firstAttributeValue(
  attributes: Record<string, unknown> | undefined,
  key: string,
  field: string
) {
  const value = attributes?.[key]
  if (!Array.isArray(value) || !value.length) return null
  const first = value[0]
  if (!first || typeof first !== 'object') return null
  const result = (first as Record<string, unknown>)[field]
  return typeof result === 'string' ? result.trim() : null
}

function attributePrice(attributes: Record<string, unknown> | undefined) {
  const offers = attributes?.purchasable_offer
  if (!Array.isArray(offers) || !offers.length) return null

  const first = offers[0] as Record<string, unknown>
  const ourPrice = first?.our_price
  if (!Array.isArray(ourPrice) || !ourPrice.length) return null

  const schedule = (ourPrice[0] as Record<string, unknown>)?.schedule
  if (!Array.isArray(schedule) || !schedule.length) return null

  const raw = (schedule[0] as Record<string, unknown>)?.value_with_tax
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? Math.max(0, parsed) : null
}

function validHttps(value?: string | null) {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

function normalizeAmazonItem(
  item: AmazonRawItem,
  marketplaceId: string
): AmazonCatalogItem | null {
  const sku = item.sku?.trim()
  if (!sku) return null

  const summary =
    item.summaries?.find((row) => row.marketplaceId === marketplaceId) ||
    item.summaries?.[0]

  const offer =
    item.offers?.find((row) => row.marketplaceId === marketplaceId) ||
    item.offers?.[0]

  const offerAmount = Number(offer?.price?.amount)
  const price = Number.isFinite(offerAmount)
    ? Math.max(0, offerAmount)
    : attributePrice(item.attributes)

  const quantity = (item.fulfillmentAvailability || []).reduce(
    (sum, row) =>
      sum +
      (Number.isFinite(Number(row.quantity))
        ? Math.max(0, Math.floor(Number(row.quantity)))
        : 0),
    0
  )

  const asin =
    summary?.asin?.trim() ||
    firstAttributeValue(item.attributes, 'merchant_suggested_asin', 'value')

  const image =
    validHttps(summary?.mainImage?.link) ||
    validHttps(
      firstAttributeValue(
        item.attributes,
        'main_product_image_locator',
        'media_location'
      )
    )

  return {
    sku,
    asin: asin || null,
    title:
      summary?.itemName?.trim() ||
      firstAttributeValue(item.attributes, 'item_name', 'value') ||
      sku,
    price,
    currency: offer?.price?.currency || 'BRL',
    quantity,
    status: Array.isArray(summary?.status) ? summary!.status! : [],
    imageUrl: image,
    productType:
      summary?.productType?.trim() ||
      item.productTypes?.[0]?.productType?.trim() ||
      null,
  }
}


type AmazonMarketplaceParticipationResponse = {
  payload?: Array<{
    marketplace?: {
      id?: string
      name?: string
      countryCode?: string
      domainName?: string
      defaultCurrencyCode?: string
      defaultLanguageCode?: string
    }
    participation?: {
      isParticipating?: boolean
      hasSuspendedListings?: boolean
    }
    storeName?: string
  }>
}

export async function amazonMarketplaceParticipations() {
  const payload = await amazonGet<AmazonMarketplaceParticipationResponse>(
    '/sellers/v1/marketplaceParticipations',
    {}
  )

  return (payload.payload || []).map((row) => ({
    id: row.marketplace?.id?.trim() || '',
    name: row.marketplace?.name?.trim() || '',
    countryCode: row.marketplace?.countryCode?.trim() || '',
    domainName: row.marketplace?.domainName?.trim() || '',
    currency: row.marketplace?.defaultCurrencyCode?.trim() || '',
    language: row.marketplace?.defaultLanguageCode?.trim() || '',
    storeName: row.storeName?.trim() || '',
    isParticipating: Boolean(row.participation?.isParticipating),
    hasSuspendedListings: Boolean(row.participation?.hasSuspendedListings),
  }))
}

export async function validateAmazonSellerContext() {
  const config = amazonSpApiConfig()
  const participations = await amazonMarketplaceParticipations()
  const configuredMarketplace = participations.find(
    (row) => row.id === config.marketplaceId
  )

  if (!configuredMarketplace) {
    const available = participations
      .filter((row) => row.id)
      .map((row) => `${row.countryCode || row.name || row.id} (${row.id})`)
      .join(', ')

    throw new AmazonSpApiError(
      'marketplace_not_authorized',
      available
        ? `O Marketplace ID configurado (${config.marketplaceId}) não pertence à conta Amazon autorizada. Marketplaces disponíveis: ${available}.`
        : 'A Amazon autenticou a aplicação, mas não retornou marketplaces vinculados à conta autorizada.',
      400
    )
  }

  return {
    marketplace: configuredMarketplace,
    participations,
  }
}

export async function amazonSellerListings(maximum = 500) {
  const config = amazonSpApiConfig()
  const collected: AmazonCatalogItem[] = []
  let nextToken = ''
  let includedData =
    'summaries,attributes,offers,fulfillmentAvailability,productTypes'

  do {
    const params = {
      marketplaceIds: config.marketplaceId,
      includedData,
      pageSize: '20',
      ...(nextToken ? { pageToken: nextToken } : {}),
    }

    let payload: AmazonSearchResponse

    try {
      payload = await amazonGet<AmazonSearchResponse>(
        `/listings/2021-08-01/items/${encodeURIComponent(config.sellerId)}`,
        params
      )
    } catch (error) {
      if (
        error instanceof AmazonSpApiError &&
        error.code === 'bad_request' &&
        !nextToken
      ) {
        try {
          includedData = 'summaries'
          payload = await amazonGet<AmazonSearchResponse>(
            `/listings/2021-08-01/items/${encodeURIComponent(config.sellerId)}`,
            {
              marketplaceIds: config.marketplaceId,
              includedData,
              pageSize: '10',
            }
          )
        } catch (minimalError) {
          if (
            minimalError instanceof AmazonSpApiError &&
            minimalError.code === 'bad_request'
          ) {
            throw new AmazonSpApiError(
              'invalid_seller_or_marketplace',
              'A autenticação Amazon está válida, mas até a consulta mínima de listagens foi recusada. Confira se AMAZON_SP_API_SELLER_ID contém exatamente o Merchant Token/Seller ID da mesma conta autoautorizada e se essa conta vende na Amazon Brasil.',
              400
            )
          }
          throw minimalError
        }
      } else {
        throw error
      }
    }

    for (const raw of payload.items || []) {
      const item = normalizeAmazonItem(raw, config.marketplaceId)
      if (item) collected.push(item)
      if (collected.length >= maximum) break
    }

    nextToken = payload.pagination?.nextToken || ''
  } while (nextToken && collected.length < maximum)

  return {
    items: collected.slice(0, maximum),
    total: collected.length,
    truncated: Boolean(nextToken),
    sellerId: config.sellerId,
    marketplaceId: config.marketplaceId,
    dataProfile:
      includedData === 'summaries' ? 'summaries' : 'full',
  }
}


export type AmazonMarketplaceOrder = {
  orderId: string
  purchaseDate: string
  lastUpdateDate: string
  status: string
  total: number
  buyerName: string | null
}

export type AmazonMarketplaceOrderItem = {
  asin: string | null
  sellerSku: string | null
  title: string | null
  quantity: number
  unitPrice: number
}

type AmazonOrdersApiResponse = {
  payload?: {
    Orders?: Array<{
      AmazonOrderId?: string
      PurchaseDate?: string
      LastUpdateDate?: string
      OrderStatus?: string
      OrderTotal?: { Amount?: string; CurrencyCode?: string }
      BuyerInfo?: { BuyerName?: string }
    }>
    NextToken?: string
  }
}

type AmazonOrderItemsApiResponse = {
  payload?: {
    OrderItems?: Array<{
      ASIN?: string
      SellerSKU?: string
      Title?: string
      QuantityOrdered?: number
      ItemPrice?: { Amount?: string; CurrencyCode?: string }
    }>
    NextToken?: string
  }
}

function amazonConfirmedOrderStatus(status?: string) {
  return ['Unshipped', 'PartiallyShipped', 'Shipped', 'InvoiceUnconfirmed'].includes(
    String(status || '')
  )
}

export async function amazonOrdersUpdatedSince(since: Date, maximum = Number.POSITIVE_INFINITY) {
  const config = amazonSpApiConfig()
  const orders: AmazonMarketplaceOrder[] = []
  const seenTokens = new Set<string>()
  let nextToken = ''
  let truncated = false

  try {
    do {
      const payload = await amazonGet<AmazonOrdersApiResponse>(
        '/orders/v0/orders',
        nextToken
          ? {
              MarketplaceIds: config.marketplaceId,
              NextToken: nextToken,
            }
          : {
              MarketplaceIds: config.marketplaceId,
              LastUpdatedAfter: since.toISOString(),
              MaxResultsPerPage: '100',
            }
      )

      for (const order of payload.payload?.Orders || []) {
        if (orders.length >= maximum) { truncated = true; break }
        if (!order.AmazonOrderId || !amazonConfirmedOrderStatus(order.OrderStatus)) {
          continue
        }
        orders.push({
          orderId: order.AmazonOrderId,
          purchaseDate: order.PurchaseDate || order.LastUpdateDate || new Date().toISOString(),
          lastUpdateDate: order.LastUpdateDate || order.PurchaseDate || new Date().toISOString(),
          status: order.OrderStatus || 'Unknown',
          total: Math.max(0, Number(order.OrderTotal?.Amount || 0)),
          buyerName: order.BuyerInfo?.BuyerName?.trim() || null,
        })
      }

      nextToken = payload.payload?.NextToken || ''
      if (nextToken && seenTokens.has(nextToken)) throw new Error('Paginação Amazon repetida; sincronização incompleta.')
      if (nextToken) seenTokens.add(nextToken)
    } while (nextToken && orders.length < maximum)
  } catch (error) {
    if (error instanceof AmazonSpApiError && error.status === 403) {
      throw new AmazonSpApiError(
        'orders_role_required',
        'A Amazon recusou a leitura de pedidos. Adicione à aplicação a função Inventory and Order Tracking (ou permissão equivalente de pedidos), autoautorize novamente a conta e atualize o Refresh Token.',
        403
      )
    }
    throw error
  }

  return {
    orders,
    truncated: truncated || Boolean(nextToken),
    sellerId: config.sellerId,
    marketplaceId: config.marketplaceId,
  }
}

export async function amazonOrderItems(orderId: string) {
  const items: AmazonMarketplaceOrderItem[] = []
  let nextToken = ''

  do {
    const payload = await amazonGet<AmazonOrderItemsApiResponse>(
      `/orders/v0/orders/${encodeURIComponent(orderId)}/orderItems`,
      nextToken ? { NextToken: nextToken } : {}
    )

    for (const item of payload.payload?.OrderItems || []) {
      const quantity = Math.max(1, Math.floor(Number(item.QuantityOrdered || 1)))
      const total = Math.max(0, Number(item.ItemPrice?.Amount || 0))
      items.push({
        asin: item.ASIN?.trim() || null,
        sellerSku: item.SellerSKU?.trim() || null,
        title: item.Title?.trim() || null,
        quantity,
        unitPrice: quantity > 0 ? total / quantity : total,
      })
    }

    nextToken = payload.payload?.NextToken || ''
  } while (nextToken)

  return items
}


export async function amazonUpdateListingQuantity(
  sku: string,
  quantity: number
) {
  const config = amazonSpApiConfig()
  const normalizedQuantity = Math.max(0, Math.floor(quantity))

  return amazonRequest<Record<string, unknown>>(
    `/listings/2021-08-01/items/${encodeURIComponent(
      config.sellerId
    )}/${encodeURIComponent(sku)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        productType: 'PRODUCT',
        patches: [
          {
            op: 'merge',
            path: '/attributes/fulfillment_availability',
            value: [
              {
                fulfillment_channel_code: 'DEFAULT',
                quantity: normalizedQuantity,
              },
            ],
          },
        ],
      }),
    },
    {
      marketplaceIds: config.marketplaceId,
    }
  )
}

/** Consulta individual autenticada, para eventos ORDER_CHANGE da conta conectada. */
export async function amazonConfirmedOrderById(orderId:string) {
  const config=amazonSpApiConfig()
  const response=await amazonGet<{payload?:NonNullable<NonNullable<AmazonOrdersApiResponse['payload']>['Orders']>[number]}>('/orders/v0/orders/'+encodeURIComponent(orderId),{})
  const order=response.payload
  if(!order||order.AmazonOrderId!==orderId||!amazonConfirmedOrderStatus(order.OrderStatus))return null
  return {orderId,sellerId:config.sellerId,purchaseDate:order.PurchaseDate||order.LastUpdateDate||new Date().toISOString(),total:Math.max(0,Number(order.OrderTotal?.Amount||0)),buyerName:order.BuyerInfo?.BuyerName?.trim()||null}
}

export type PedidoAmazonFiscal={
 orderId?:string; salesChannel?:{marketplaceId?:string};programs?:string[]
 buyer?: { buyerName?: string; buyerEmail?: string }
 proceeds?:{grandTotal?:{amount?:string|number;currencyCode?:string}}
 fulfillment?:{fulfilledBy?:string;fulfillmentStatus?:string}
 tax?:{
   taxInvoicing?:{invoiceStatus?:string}
   taxRegistrations?:Array<{entityType?:string;legalName?:string;taxRegistrationType?:string;taxRegistrationNumber?:string}>
 }
}
export async function pedidoAmazonFiscal(id:string, incluirComprador=false){
 const config=amazonSpApiConfig()
 const result=await amazonGet<{order?:PedidoAmazonFiscal}>('/orders/2026-01-01/orders/'+encodeURIComponent(id),{
  includedData:incluirComprador?'FULFILLMENT,TAX,PROCEEDS,BUYER':'FULFILLMENT,TAX,PROCEEDS',
 },AbortSignal.timeout(12000))
 return {order:result.order,sellerId:config.sellerId,marketplaceId:config.marketplaceId}
}


type AmazonFinancialTransaction = {
  transactionId?:string
  transactionStatus?:string
  transactionType?:string
  postedDate?:string
  totalAmount?:{currencyCode?:string;currencyAmount?:number|string}
  relatedIdentifiers?:Array<{relatedIdentifierName?:string;relatedIdentifierValue?:string}>
}
export async function amazonFinancialTransactions(since:Date,until:Date) {
  const config=amazonSpApiConfig()
  const collected=new Map<string,AmazonFinancialTransaction>()
  const tokens=new Set<string>()
  let nextToken=''
  const deadline=Date.now()+100_000
  for(let page=0;page<50;page++){
    if(Date.now()>deadline)return {transactions:[...collected.values()],complete:false}
    const result=await amazonGet<{payload?:{transactions?:AmazonFinancialTransaction[];nextToken?:string}}>(
      '/finances/2024-06-19/transactions',
      nextToken?{nextToken}:{postedAfter:since.toISOString(),postedBefore:until.toISOString(),marketplaceId:config.marketplaceId},
      AbortSignal.timeout(15000))
    if(!Array.isArray(result.payload?.transactions))throw new Error('Amazon: resposta financeira sem transações verificáveis.')
    for(const row of result.payload.transactions){
      if(!row.transactionId)throw new Error('Amazon: transação sem identificador; consulta incompleta.')
      collected.set(row.transactionId,row)
    }
    const token=result.payload.nextToken||''
    if(!token)return {transactions:[...collected.values()],complete:true}
    if(tokens.has(token))throw new Error('Amazon: paginação financeira repetida.')
    tokens.add(token)
    nextToken=token
    await new Promise(resolve=>setTimeout(resolve,2100))
  }
  return {transactions:[...collected.values()],complete:false}
}

/** Confere SKU, ASIN e estoque atendido pelo vendedor antes de enviar um PATCH. */
export async function amazonSellerStockSnapshot(sku:string,expectedAsin:string){
  const config=amazonSpApiConfig()
  const item=await amazonGet<AmazonRawItem>(
    '/listings/2021-08-01/items/'+encodeURIComponent(config.sellerId)+'/'+encodeURIComponent(sku),
    {marketplaceIds:config.marketplaceId,includedData:'summaries,fulfillmentAvailability'},AbortSignal.timeout(12000))
  const summaries=item.summaries?.filter(s=>s.marketplaceId===config.marketplaceId)||[]
  if(item.sku!==sku||summaries.length!==1||summaries[0].asin!==expectedAsin)
    throw new Error('Amazon: vínculo SKU/ASIN não confirmado para a conta vendedora.')
  const entries=item.fulfillmentAvailability||[]
  if(entries.length!==1||entries[0].fulfillmentChannelCode!=='DEFAULT'||
      !Number.isInteger(entries[0].quantity)||Number(entries[0].quantity)<0)
    throw new Error('Amazon: estoque FBA, multi-local ou canal de atendimento não identificado; envio bloqueado.')
  return Number(entries[0].quantity)
}
