import { db } from './db'
import { normalize, type ShopProduct } from './storefront-catalog'
import { paidSaleWhere } from './sales-policy'
export async function personalize(
  candidates: ShopProduct[],
  clienteId: string,
  petId: string,
) {
  const pet = await db.pet.findFirst({
    where: { id: petId, clienteId, ativo: true },
    select: { especie: true, raca: true, porte: true, nascimento: true },
  })
  if (!pet) return null
  const [preferences, orders] = await Promise.all([
    db.customerPreference.findMany({
      where: { clienteId, favorite: true },
      select: { produtoId: true },
    }),
    db.venda.findMany({
      where: { clienteId, ...paidSaleWhere },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: { itens: { select: { produtoId: true } } },
    }),
  ])
  const favorites = new Set(preferences.map((p) => p.produtoId)),
    recent = new Set(orders.flatMap((o) => o.itens.map((i) => i.produtoId)))
  const kind = normalize(pet.especie),
    cat = /gato|felin/.test(kind),
    dog = /cachorr|canin|cao/.test(kind)
  const puppy =
    pet.nascimento &&
    Date.now() >= +pet.nascimento &&
    Date.now() - +pet.nascimento < 365 * 86400000
  return candidates
    .flatMap((product) => {
      const words = normalize(
          [product.nome, product.categoria, product.descricao].join(' '),
        ),
        forCat = /\b(gatos?|felinos?)\b/.test(words),
        forDog = /\b(caes|cao|cachorros?|caninos?)\b/.test(words)
      if ((cat && forDog && !forCat) || (dog && forCat && !forDog)) return []
      const ids = [product.id, ...(product.variantes || []).map((v) => v.id)]
      const score =
        4 * Number(ids.some((id) => favorites.has(id))) +
        2 * Number(ids.some((id) => recent.has(id))) +
        Number((cat && forCat) || (dog && forDog)) +
        Number(!!pet.porte && words.includes(normalize(pet.porte))) +
        Number(!!pet.raca && words.includes(normalize(pet.raca))) +
        Number(!!puppy && words.includes('filhote'))
      return [{ product, score }]
    })
    .sort((a, b) => b.score - a.score)
    .map((p) => p.product)
}
