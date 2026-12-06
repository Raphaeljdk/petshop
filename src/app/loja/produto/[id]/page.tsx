import { cache } from 'react'
import { notFound } from 'next/navigation'
import { AuthScreen } from '@/components/auth/AuthScreen'
import { db } from '@/lib/db'
import { isServiceProduct, officialStockFromSources } from '@/lib/product-stock'
import { shopMetadata, storeOrigin, structuredJson } from '@/lib/storefront-seo'
const lookup = cache(async (id: string) => {
  if (!id || id.length > 160) return null
  const p = await db.produto.findFirst({
    where: { id, ativo: true },
    select: {
      id: true,
      nome: true,
      descricao: true,
      categoria: true,
      preco: true,
      precoPromo: true,
      estoque: true,
      estoqueIlimitado: true,
      imageUrl: true,
    },
  })
  return p && !isServiceProduct(p) ? p : null
})
type Props = { params: Promise<{ id: string }> }
const pathFor = (id: string) => '/loja/produto/' + encodeURIComponent(id)
const description = (s: string | null, name: string) =>
  s
    ?.replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180) || name + ' na boutique Matilha Prado em São Paulo.'
export async function generateMetadata({ params }: Props) {
  const p = await lookup((await params).id)
  if (!p) notFound()
  return shopMetadata(
    p.nome + ' | Matilha Prado',
    description(p.descricao, p.nome),
    pathFor(p.id),
    p.imageUrl,
  )
}
export default async function ProdutoPublico({ params }: Props) {
  const p = await lookup((await params).id)
  if (!p) notFound()
  const url = storeOrigin + pathFor(p.id)
  const price = p.precoPromo && p.precoPromo > 0 && p.precoPromo < p.preco ? p.precoPromo : p.preco
  const item = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.nome,
    description: description(p.descricao, p.nome),
    category: p.categoria,
    image: p.imageUrl && /^https:\/\//.test(p.imageUrl) ? p.imageUrl : undefined,
    url,
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'BRL',
      price,
      availability:
        officialStockFromSources(p) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
  }
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredJson(item) }} />
      <noscript>
        <h1>{p.nome}</h1>
        <p>{item.description}</p>
        <p>{price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p>
      </noscript>
      <AuthScreen initialProductId={p.id} />
    </>
  )
}
