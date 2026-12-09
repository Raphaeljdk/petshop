import { test, expect } from 'bun:test'
import {
  available,
  catalogGroups,
  makeSearchIndex,
  onShelf,
  searchCatalog,
  storefrontCollections,
  variationValues,
  type ShopProduct,
} from '../src/lib/storefront-catalog'
const make = (
  id: string,
  categoria: string,
  nome: string,
  extra: Partial<ShopProduct> = {},
): ShopProduct => ({
  id,
  nome,
  categoria,
  marca: 'Kong',
  preco: 80,
  precoPromo: null,
  estoque: 2,
  imageUrl: null,
  ...extra,
})
test('classifica somente os grupos sustentados pelo catálogo', () => {
  const p = make('qa', 'PET_FOOD', 'Biscoitos para cães')
  const g = catalogGroups([p]).map((x) => x.id)
  expect(g).toContain('alimentacao')
  expect(g).toContain('cachorros')
  expect(g).not.toContain('gatos')
  expect(g).not.toContain('higiene')
  expect(
    catalogGroups([make('roupa', 'PET_APPAREL', 'Casaco Bonito pra Cachorro')]).map((x) => x.id),
  ).not.toContain('cachorros')
  expect(
    catalogGroups([make('br', 'Dispensadores de Petiscos', 'Brinquedo')]).map((x) => x.id),
  ).not.toContain('petiscos')
})
test('disponibilidade, promoções e novidades vêm do cadastro', () => {
  const p = make('a', 'A', 'A', { createdAt: '2026-11-04T00:00:00Z', precoPromo: 65 })
  expect(available({ ...p, estoque: 0 })).toBe(false)
  expect(available({ ...p, estoque: 0, estoqueIlimitado: true })).toBe(true)
  expect(onShelf(p, 'ofertas')).toBe(true)
  expect(onShelf({ ...p, precoPromo: 90 }, 'ofertas')).toBe(false)
  expect(onShelf(p, 'novidades', Date.parse('2026-11-27'))).toBe(true)
  expect(onShelf(p, 'novidades', Date.parse('2026-12-27'))).toBe(false)
  expect(onShelf(p, 'mais-vendidos')).toBe(false)
})
test('busca por nome, marca e categoria tolera um erro e preserva ordenação numérica', () => {
  const index = makeSearchIndex([
    make('b', 'Brinquedos', 'Corda'),
    make('a', 'Higiene', 'Escova', { preco: 25 }),
  ])
  expect(searchCatalog(index, 'brinqueods', 'relevancia').map((x) => x.id)).toEqual(['b'])
  expect(searchCatalog(index, 'kong', 'menor').map((x) => x.id)).toEqual(['a', 'b'])
  expect(searchCatalog(index, 'escóva', 'relevancia')[0]?.id).toBe('a')
})

test('coleções usam estoque, histórico e favoritos reais', () => {
  const a = make('a', 'Brinquedos', 'Corda', { bestSellerRank: 1, corLabel: 'Azul' }),
    b = make('b', 'Brinquedos', 'Bola'),
    c = make('c', 'Higiene', 'Shampoo', { estoque: 0 })
  const q = storefrontCollections([a, b, c], ['a', 'c'], ['b', 'c'], new Set(['b']))
  expect(q.destaques).toEqual(['b'])
  expect(q.visualizados).toEqual(['a'])
  expect(q.recomendados).toEqual(['b'])
  expect(q.favoritos).toEqual(['b'])
  expect(variationValues({ ...a, variantes: [a, { ...b, estoque: 0, corLabel: 'Preto' }] })).toEqual([
    'Azul',
  ])
  expect(storefrontCollections([a, b], [], [], null).destaques).toEqual(['a'])
})

test('agrupa códigos e categorias genéricas sem perder produtos', () => {
  const products = [
    make('a', 'PET_SUPPLIES', 'Produto importado'),
    make('b', 'Pet Shop', 'Produto legado'),
    make('c', 'Outros', 'Produto diverso'),
    make('d', 'Ossos', 'Osso'),
    make('e', 'Manuais', 'Manual'),
    make('f', 'PET_APPAREL', 'Roupa'),
  ]
  const groups = catalogGroups(products)
  expect(groups.map(g => g.label)).toEqual(['Roupas', 'Ossos', 'Guias e manuais', 'Outros produtos'])
  expect(products.filter(groups.find(g => g.id === 'outros-produtos')!.match).map(p => p.id)).toEqual(['a', 'b', 'c'])
  expect(products.every(p => groups.some(g => g.match(p)))).toBe(true)
})
