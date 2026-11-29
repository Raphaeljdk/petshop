import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  getZettaProduct,
  zettaProductBasePrice,
  zettaProductPromoPrice,
  zettaProductStock,
} from '@/lib/zetta-products'
import { mercadoLivreAccessToken } from '@/lib/mercado-livre'
import { legacyProductById } from '@/lib/product-compat'
import { isServiceProduct, officialStockFromSources } from '@/lib/product-stock'
import { getProductBrand, SEM_MARCA } from '@/lib/product-brands'

export const dynamic = 'force-dynamic'

function cleanText(value?: string | null) {
  if (!value) return null

  const withoutHtml = value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return withoutHtml || null
}

function localPayload(local: {
  id: string
  nome: string
  descricao: string | null
  categoria: string
  preco: number
  precoPromo: number | null
  estoque: number
  estoqueHub?: number | null
  estoqueZetta?: number | null
  estoqueMercadoLivre?: number | null
  estoqueAmazon?: number | null
  estoqueIlimitado: boolean
  zettaProCod?: number | null
  mlItemId?: string | null
  amazonAsin?: string | null
  imageUrl: string | null
  sku: string | null
}, brand: string | null) {
  return {
    id: local.id,
    nome: local.nome,
    descricao: cleanText(local.descricao),
    categoria: local.categoria,
    preco: local.preco,
    precoPromo: local.precoPromo,
    estoque: local.estoqueIlimitado
      ? local.estoque
      : officialStockFromSources(local),
    estoqueIlimitado: local.estoqueIlimitado,
    imageUrl: local.imageUrl,
    imagens: local.imageUrl ? [local.imageUrl] : [],
    marca: brand,
    modelo: null,
    peso: null,
    altura: null,
    largura: null,
    comprimento: null,
    sku: local.sku,
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    let local
    try {
      local = await db.produto.findUnique({
        where: { id },
      })
    } catch (schemaError) {
      console.warn(
        '[public/produtos/:id] schema novo ainda não aplicado; usando leitura compatível:',
        schemaError instanceof Error ? schemaError.message : schemaError
      )
      local = await legacyProductById(id)
    }

    const storefront = new URL(request.url).searchParams.get('vitrine') === '1'
    if (!local || !local.ativo || (storefront && isServiceProduct(local))) {
      return NextResponse.json({ error: 'Produto não encontrado.' }, { status: 404 })
    }

    const brand = storefront ? getProductBrand(local) : null
    const shopItem = localPayload(local, brand === SEM_MARCA ? null : brand)
    // Em Preview, a vitrine lê somente o ERP. Abrir uma ficha não renova tokens comerciais.
    if (storefront && process.env.VERCEL_ENV === 'preview') {
      const origem = local.zettaProCod ? 'zetta'
        : local.mlItemId ? 'mercado_livre'
        : local.amazonAsin ? 'amazon'
        : 'hub'
      return NextResponse.json({ ...shopItem, origem })
    }
    const shopPricesAndStock = storefront
      ? { preco: shopItem.preco, precoPromo: shopItem.precoPromo, estoque: shopItem.estoque }
      : {}
    if (local.mlItemId && !local.zettaProCod) {
      try {
        const { mercadoLivreCategoryNames, mercadoLivreItemDetails } = await import('@/lib/mercado-livre-items')
        const { token } = await mercadoLivreAccessToken()
        const official = await mercadoLivreItemDetails(local.mlItemId, token)
        const categoryNames = await mercadoLivreCategoryNames(
          [official.categoryId],
          token
        )
        const images =
          official.images.length > 0
            ? official.images
            : local.imageUrl
              ? [local.imageUrl]
              : []

        return NextResponse.json({
          id: local.id,
          nome: official.title || local.nome,
          descricao: cleanText(official.description) || cleanText(local.descricao),
          categoria:
            (official.categoryId && categoryNames.get(official.categoryId)) ||
            local.categoria,
          preco: official.price,
          precoPromo: null,
          estoque: official.status === 'active' ? official.quantity : 0,
          estoqueIlimitado: local.estoqueIlimitado,
          imageUrl: images[0] || local.imageUrl,
          imagens: images,
          marca: shopItem.marca,
          modelo: null,
          peso: null,
          altura: null,
          largura: null,
          comprimento: null,
          sku: official.sku || local.sku,
          origem: 'mercado_livre',
          marketplaceUrl: official.permalink,
          ...shopPricesAndStock,
        })
      } catch (mercadoLivreError) {
        console.error(
          '[public/produtos/:id] Mercado Livre indisponível, usando cache local:',
          mercadoLivreError
        )

        return NextResponse.json({
          ...shopItem,
          origem: 'mercado_livre',
        })
      }
    }

    if (!local.zettaProCod) {
      return NextResponse.json({
        ...shopItem,
        origem: local.amazonAsin
          ? 'amazon'
          : local.mlItemId
            ? 'mercado_livre'
            : 'hub',
      })
    }

    try {
      const official = await getZettaProduct(local.zettaProCod)
      const descriptionParts = [
        cleanText(official.complemento),
        cleanText(official.observacao),
      ].filter(Boolean)

      return NextResponse.json({
        id: local.id,
        nome: official.nome || local.nome,
        descricao:
          descriptionParts.length > 0
            ? descriptionParts.join('\n\n')
            : cleanText(local.descricao),
        categoria: local.categoria,
        preco: zettaProductBasePrice(official),
        precoPromo: zettaProductPromoPrice(official),
        estoque: zettaProductStock(official),
        estoqueIlimitado: local.estoqueIlimitado,
        imageUrl: official.galeria?.[0] || local.imageUrl,
        imagens:
          official.galeria && official.galeria.length > 0
            ? official.galeria
            : local.imageUrl
              ? [local.imageUrl]
              : [],
        marca: official.marca || shopItem.marca,
        modelo: official.modelo || null,
        peso: official.peso ?? null,
        altura: official.altura ?? null,
        largura: official.largura ?? null,
        comprimento: official.comprimento ?? null,
        sku: local.sku,
        origem: 'zetta',
        ...shopPricesAndStock,
      })
    } catch (siggmaError) {
      console.error(
        '[public/produtos/:id] Siggma indisponível, usando cache local:',
        siggmaError
      )

      return NextResponse.json({
        ...shopItem,
        origem: 'zetta',
      })
    }
  } catch (error) {
    console.error('[public/produtos/:id] erro:', error)
    return NextResponse.json(
      { error: 'Não foi possível carregar os detalhes do produto.' },
      { status: 500 }
    )
  }
}
