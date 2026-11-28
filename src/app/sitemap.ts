import type { MetadataRoute } from 'next'
import { unstable_cache } from 'next/cache'
import { db } from '@/lib/db'
import { isServiceProduct } from '@/lib/product-stock'
import { storeOrigin } from '@/lib/storefront-seo'
export const dynamic = 'force-dynamic'
const sitemapProducts = unstable_cache(
  () =>
    db.produto.findMany({
      where: { ativo: true },
      select: { id: true, nome: true, categoria: true, estoqueIlimitado: true, updatedAt: true },
    }),
  ['matilha-public-sitemap-v1'],
  { revalidate: 3600 },
)
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = ['/', '/loja', '/atendimento', '/privacidade'].map((path) => ({
    url: storeOrigin + path,
  }))
  const products = await sitemapProducts()
  return pages.concat(
    products
      .filter((p) => !isServiceProduct(p))
      .map((p) => ({
        url: storeOrigin + '/loja/produto/' + encodeURIComponent(p.id),
        lastModified: p.updatedAt,
      })),
  )
}
