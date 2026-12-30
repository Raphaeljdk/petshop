import 'server-only'

type MercadoLivrePicture = {
  id?: string
  url?: string
  secure_url?: string
}

type MercadoLivreAttribute = {
  id?: string
  value_name?: string | null
}

type MercadoLivreItemBody = {
  id?: string
  seller_id?: number | string
  title?: string
  price?: number
  currency_id?: string
  available_quantity?: number
  status?: string
  sub_status?: string[]
  tags?: string[]
  permalink?: string
  thumbnail?: string
  secure_thumbnail?: string
  category_id?: string
  seller_custom_field?: string | null
  pictures?: MercadoLivrePicture[]
  attributes?: MercadoLivreAttribute[]
  variations?: Array<{id?:number|string}>
}

type MercadoLivreBulkResult = {
  id?: string
  status_code?: number
  code?: number
  body?: MercadoLivreItemBody
}

export type MercadoLivreCatalogItem = {
  id: string
  sellerId: string | null
  title: string
  price: number
  currency: string
  quantity: number
  quantityVerified?:boolean
  variationCount?:number|null
  status: string
  subStatus: string[]
  tags: string[]
  permalink: string | null
  thumbnail: string | null
  images: string[]
  categoryId: string | null
  sku: string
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

function chunks<T>(items: T[], size: number) {
  const result: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size))
  }
  return result
}

function sellerSku(body: MercadoLivreItemBody) {
  const fromAttribute = body.attributes?.find(
    (attribute) => attribute.id === 'SELLER_SKU' && attribute.value_name
  )?.value_name

  return body.seller_custom_field?.trim() || fromAttribute?.trim() || body.id || ''
}

function normalizeBulkItem(result: MercadoLivreBulkResult): MercadoLivreCatalogItem | null {
  const body = result.body
  const rawStatusCode = result.status_code ?? result.code
  const statusCode =
    rawStatusCode == null || String(rawStatusCode).trim() === ''
      ? null
      : Number(rawStatusCode)
  const itemId = body?.id || result.id

  // The new /items/bulk endpoint can omit verbose metadata when the response
  // is filtered with attributes=body.*. A valid body + item id is enough.
  // Only reject when Mercado Livre explicitly reports a non-2xx item status.
  if (
    !body ||
    !itemId ||
    (statusCode != null && Number.isFinite(statusCode) && (statusCode < 200 || statusCode >= 300))
  ) {
    return null
  }

  // /items/bulk returns the item id at the root of each verbose result.
  // Keep body.id as a fallback for the legacy multiget response while both
  // formats coexist during Mercado Livre's migration.
  const normalizedBody: MercadoLivreItemBody = body.id
    ? body
    : { ...body, id: itemId }

  const images = (normalizedBody.pictures || [])
    .map((picture) => validHttps(picture.secure_url) || validHttps(picture.url))
    .filter((value): value is string => Boolean(value))

  const thumbnail =
    images[0] ||
    validHttps(normalizedBody.secure_thumbnail) ||
    validHttps(normalizedBody.thumbnail)

  return {
    id: itemId,
    sellerId: normalizedBody.seller_id == null ? null : String(normalizedBody.seller_id),
    title: normalizedBody.title?.trim() || 'Produto sem título',
    price: Number.isFinite(Number(normalizedBody.price))
      ? Math.max(0, Number(normalizedBody.price))
      : 0,
    currency: normalizedBody.currency_id || 'BRL',
    quantity: Number.isFinite(Number(normalizedBody.available_quantity))
      ? Math.max(0, Math.floor(Number(normalizedBody.available_quantity)))
      : 0,
    quantityVerified:typeof normalizedBody.available_quantity==='number'&&Number.isInteger(normalizedBody.available_quantity)&&normalizedBody.available_quantity>=0,
    variationCount:Array.isArray(normalizedBody.variations)?normalizedBody.variations.length:null,
    status: normalizedBody.status || 'unknown',
    subStatus: normalizedBody.sub_status || [],
    tags: normalizedBody.tags || [],
    permalink: validHttps(normalizedBody.permalink),
    thumbnail,
    images,
    categoryId: normalizedBody.category_id || null,
    sku: sellerSku(normalizedBody),
  }
}

export async function mercadoLivreSellerItemIds(
  sellerId: string,
  token: string,
  maximum = 1000
) {
  const ids: string[] = []
  const limit = 50
  let offset = 0
  let total = 0

  do {
    const url = new URL(
      `https://api.mercadolibre.com/users/${encodeURIComponent(sellerId)}/items/search`
    )
    url.searchParams.set('limit', String(limit))
    url.searchParams.set('offset', String(offset))

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })

    if (!response.ok) {
      throw new Error(`Busca de anúncios falhou (${response.status})`)
    }

    const payload = (await response.json()) as {
      results?: string[]
      paging?: { total?: number }
    }

    const pageIds = (payload.results || []).filter((id) => /^ML[A-Z]\d+$/.test(id))
    ids.push(...pageIds)

    total = Math.max(0, Number(payload.paging?.total || 0))
    offset += limit
  } while (offset < total && ids.length < maximum)

  return {
    ids: ids.slice(0, maximum),
    total,
    truncated: total > maximum,
  }
}

export async function mercadoLivreItemsByIds(ids: string[], token: string) {
  const uniqueIds = [...new Set(ids.filter((id) => /^ML[A-Z]\d+$/.test(id)))]
  const items: MercadoLivreCatalogItem[] = []

  for (const group of chunks(uniqueIds, 20)) {
    const url = new URL('https://api.mercadolibre.com/items/bulk')
    url.searchParams.set('ids', group.join(','))
    url.searchParams.set(
      'attributes',
      [
        'body.id',
        'body.seller_id',
        'body.title',
        'body.price',
        'body.currency_id',
        'body.available_quantity',
        'body.status',
        'body.sub_status',
        'body.tags',
        'body.permalink',
        'body.thumbnail',
        'body.secure_thumbnail',
        'body.category_id',
        'body.seller_custom_field',
        'body.pictures',
        'body.attributes',
        'body.variations',
      ].join(',')
    )

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })

    if (!response.ok) {
      throw new Error(`Detalhes dos anúncios falharam (${response.status})`)
    }

    const payload = (await response.json()) as unknown
    const bulkResults = Array.isArray(payload)
      ? (payload as MercadoLivreBulkResult[])
      : []

    const normalized = bulkResults
      .map(normalizeBulkItem)
      .filter((item): item is MercadoLivreCatalogItem => item !== null)

    if (normalized.length) {
      items.push(...normalized)
      continue
    }

    // Temporary compatibility fallback while Mercado Livre transitions from
    // the legacy multiget to /items/bulk. The single-item endpoint remains
    // supported and prevents a valid seller catalog from rendering as empty
    // when the verbose bulk envelope changes.
    const fallbackItems = await Promise.all(
      group.map(async (itemId) => {
        const itemResponse = await fetch(
          `https://api.mercadolibre.com/items/${encodeURIComponent(itemId)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          }
        )

        if (!itemResponse.ok) return null

        const body = (await itemResponse.json()) as MercadoLivreItemBody
        return normalizeBulkItem({
          id: itemId,
          status_code: itemResponse.status,
          body,
        })
      })
    )

    items.push(
      ...fallbackItems.filter(
        (item): item is MercadoLivreCatalogItem => item !== null
      )
    )
  }

  return items
}

export async function mercadoLivreCategoryNames(
  categoryIds: Array<string | null>,
  token: string
) {
  const uniqueIds = [...new Set(categoryIds.filter((id): id is string => Boolean(id)))]
  const entries = await Promise.all(
    uniqueIds.map(async (categoryId) => {
      try {
        const response = await fetch(
          `https://api.mercadolibre.com/categories/${encodeURIComponent(categoryId)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          }
        )

        if (!response.ok) return [categoryId, 'Mercado Livre'] as const
        const payload = (await response.json()) as { name?: string }
        return [categoryId, payload.name?.trim() || 'Mercado Livre'] as const
      } catch {
        return [categoryId, 'Mercado Livre'] as const
      }
    })
  )

  return new Map(entries)
}

export async function mercadoLivreItemDetails(itemId: string, token: string) {
  const [itemResponse, descriptionResponse] = await Promise.all([
    fetch(
      `https://api.mercadolibre.com/items/${encodeURIComponent(itemId)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      }
    ),
    fetch(
      `https://api.mercadolibre.com/items/${encodeURIComponent(itemId)}/description`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      }
    ),
  ])

  if (!itemResponse.ok) {
    throw new Error(`Detalhes do anúncio falharam (${itemResponse.status})`)
  }

  const item = (await itemResponse.json()) as MercadoLivreItemBody
  const description = descriptionResponse.ok
    ? ((await descriptionResponse.json()) as { plain_text?: string })
    : null

  const normalized = normalizeBulkItem({
    status_code: 200,
    body: item,
  })

  if (!normalized) throw new Error('Anúncio do Mercado Livre inválido')

  return {
    ...normalized,
    description: description?.plain_text?.trim() || null,
  }
}


export async function mercadoLivreUpdateStock(
  itemId: string,
  quantity: number,
  token: string
) {
  const response = await fetch(
    `https://api.mercadolibre.com/items/${encodeURIComponent(itemId)}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        available_quantity: Math.max(0, Math.floor(quantity)),
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    }
  )

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const message =
      typeof payload?.message === 'string'
        ? payload.message
        : `HTTP ${response.status}`
    throw new Error(
      `Mercado Livre recusou a atualização de estoque do anúncio ${itemId} (HTTP ${response.status}${typeof payload?.code==='string'?', '+payload.code:''}): ${message}`
    )
  }

  return payload
}


/** Status externo: só altera um anúncio que ainda esteja elegível na plataforma. */
export async function mercadoLivreUpdateListingStatus(
  itemId: string, status:'active'|'paused',token:string
){
  const response=await fetch('https://api.mercadolibre.com/items/'+encodeURIComponent(itemId),{
    method:'PUT',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},
    body:JSON.stringify({status}),
    cache:'no-store',
    signal:AbortSignal.timeout(15000),
  })
  const payload=await response.json().catch(()=>null)
  if(!response.ok){
    const code=typeof payload?.code==='string'?payload.code:''
    const message=typeof payload?.message==='string'?payload.message:'Status HTTP '+response.status
    throw new Error('Mercado Livre não autorizou mudar o status do anúncio '+itemId+
      ' (HTTP '+response.status+(code?', '+code:'')+'): '+message)
  }
  return payload as {status?:string;id?:string}
}
