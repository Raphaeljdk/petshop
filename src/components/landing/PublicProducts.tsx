'use client'

import { useMemo, useRef, useState } from 'react'
import { ChevronRight, Heart, Package, Search, ShoppingBag, SlidersHorizontal, Tag } from 'lucide-react'
import { SEM_MARCA, MARCA_PERSONALIZAVEIS } from '@/lib/product-brands'
import {
  available,
  storefrontCollections,
  variationValues,
  hasOffer,
  makeSearchIndex,
  money,
  onShelf,
  price,
  searchCatalog,
  type Shelf,
  type ShopGroup,
  type ShopProduct,
  type ShopSort,
} from '@/lib/storefront-catalog'

export type ShopFilter = {
  shelf: Shelf
  brand?: string
  category?: string
  variation?: string
  availability?: 'todos' | 'esgotados'
}
export const shelfLabels: Record<Shelf, string> = {
  catalogo: 'Todos os produtos',
  'mais-vendidos': 'Mais vendidos',
  novidades: 'Novidades',
  ofertas: 'Ofertas da semana',
  destaques: 'Destaques',
  recomendados: 'Recomendados',
  personalizaveis: 'Personalizáveis',
  favoritos: 'Meus favoritos',
  visualizados: 'Últimos visualizados',
}
type Props = {
  products: ShopProduct[]
  groups: ShopGroup[]
  filter: ShopFilter
  onFilter: (f: ShopFilter) => void
  status: string
  retry: () => void
  onOpen: (p: ShopProduct) => void
  favorites: Set<string> | null
  onFavorite: (p: ShopProduct) => void
  favoriteBusy: boolean
  viewed: string[]
  featured: string[]
  onSignIn: () => void
}
const recentKey = 'matilha:buscas:v1'
function readRecent(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(recentKey) || '[]')
    return Array.isArray(value) ? value.filter((x) => typeof x === 'string').slice(0, 5) : []
  } catch {
    return []
  }
}
export function PublicProducts({
  products,
  groups,
  filter,
  onFilter,
  status,
  retry,
  onOpen,
  favorites,
  onFavorite,
  favoriteBusy,
  viewed,
  featured,
  onSignIn,
}: Props) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<ShopSort>('relevancia')
  const [limit, setLimit] = useState(8)
  const [suggesting, setSuggesting] = useState(false)
  const [recent, setRecent] = useState<string[]>([])
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set())
  const input = useRef<HTMLInputElement>(null)
  const group = groups.find((g) => g.id === filter.category)
  const collections = useMemo(
    () => storefrontCollections(products, viewed, featured, favorites),
    [products, viewed, featured, favorites],
  )
  const ordered = filter.shelf in collections ? collections[filter.shelf as keyof typeof collections] : null
  const brands = useMemo(
    () =>
      [
        ...new Set(products.map((p) => p.marca).filter((b): b is string => Boolean(b && b !== SEM_MARCA))),
      ].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [products],
  )
  const variations = useMemo(
    () =>
      [...new Set(products.flatMap((p) => variationValues(p, !filter.availability)))].sort((a, b) =>
        a.localeCompare(b, 'pt-BR'),
      ),
    [products, filter.availability],
  )
  const base = useMemo(
    () =>
      products.filter((p) => {
        if (filter.availability === 'esgotados' ? available(p) : !filter.availability && !available(p))
          return false
        if (ordered && !ordered.includes(p.id)) return false
        if (
          filter.shelf === 'personalizaveis' &&
          p.marca !== MARCA_PERSONALIZAVEIS &&
          !groups.find((g) => g.id === 'personalizaveis')?.match(p)
        )
          return false
        return (
          (!filter.brand || p.marca === filter.brand) &&
          (!group || group.match(p)) &&
          (!filter.variation || variationValues(p, !filter.availability).includes(filter.variation)) &&
          onShelf(p, filter.shelf)
        )
      }),
    [products, group, groups, filter, ordered],
  )
  const index = useMemo(() => makeSearchIndex(base), [base])
  const matches = useMemo(() => {
    const rows = searchCatalog(
      index,
      query,
      sort === 'relevancia' && filter.shelf === 'novidades' ? 'novidades' : sort,
    )
    if (!query && sort === 'relevancia' && filter.shelf === 'mais-vendidos')
      rows.sort((a, b) => a.bestSellerRank! - b.bestSellerRank!)
    if (!query && sort === 'relevancia' && ordered)
      rows.sort((a, b) => ordered.indexOf(a.id) - ordered.indexOf(b.id))
    return rows
  }, [index, query, sort, filter.shelf, ordered])
  const allIndex = index
  const suggestions = useMemo(
    () =>
      query.trim()
        ? searchCatalog(allIndex, query, 'relevancia')
            .slice(0, 5)
            .map((p) => p.nome)
        : recent,
    [query, allIndex, recent],
  )
  function save(q: string) {
    const term = q.trim().slice(0, 80)
    if (!term) return
    const items = [term, ...readRecent().filter((x) => x !== term)].slice(0, 5)
    try {
      localStorage.setItem(recentKey, JSON.stringify(items))
    } catch {}
    setRecent(items)
  }
  function choose(s: string) {
    setQuery(s)
    setLimit(8)
    save(s)
    setSuggesting(false)
    input.current?.focus()
  }
  function clear() {
    setQuery('')
    setLimit(8)
    onFilter({ shelf: 'catalogo' })
  }
  function selectShelf(shelf: Shelf) {
    setQuery('')
    setLimit(8)
    onFilter({ shelf })
  }
  return (
    <section className="mp-section mp-shop" id="produtos" aria-labelledby="shop-title">
      <div className="mp-heading">
        <ShoppingBag className="mp-heading-icon" />
        <div>
          <h2 id="shop-title" tabIndex={-1}>
            Boutique Matilha Prado
          </h2>
          <p>Produtos disponíveis para o seu pet.</p>
        </div>
      </div>
      <div className="mp-shop-tools">
        <form
          role="search"
          className="mp-search"
          onSubmit={(e) => {
            e.preventDefault()
            save(query)
            setSuggesting(false)
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setSuggesting(false)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setSuggesting(false)
          }}
        >
          <Search />
          <input
            ref={input}
            id="mp-search"
            type="search"
            autoComplete="off"
            maxLength={80}
            placeholder="Buscar na loja"
            aria-label="Buscar por produto, marca ou categoria"
            value={query}
            onFocus={() => {
              setRecent(readRecent())
              setSuggesting(true)
            }}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(8)
              setSuggesting(true)
            }}
          />
          {suggesting && suggestions.length > 0 && (
            <div className="mp-suggestions">
              <small>{query ? 'Sugestões' : 'Buscas recentes'}</small>
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => choose(s)}>
                  {s}
                  <ChevronRight />
                </button>
              ))}
            </div>
          )}
        </form>
        <label className="mp-mobile-shelf">
          Coleção
          <select value={filter.shelf} onChange={(e) => selectShelf(e.target.value as Shelf)}>
            {(Object.keys(shelfLabels) as Shelf[]).map((s) => <option key={s} value={s}>{s === 'catalogo' ? 'Todas' : shelfLabels[s]}</option>)}
          </select>
        </label>
        <label className="mp-sort">
          <SlidersHorizontal />
          <span className="mp-sort-caption" aria-hidden="true">Ordenar</span>
          <select aria-label="Ordenar produtos" value={sort} onChange={(e) => setSort(e.target.value as ShopSort)}>
            <option value="relevancia">Relevância</option>
            <option value="menor">Menor preço</option>
            <option value="maior">Maior preço</option>
            <option value="novidades">Mais recentes</option>
          </select>
        </label>
      </div>
      <details className="mp-facet-panel">
        <summary>
          <SlidersHorizontal size={16} /> Filtrar produtos
        </summary>
        <div className="mp-facets">
          <label>
            Disponibilidade
            <select
              value={filter.availability || 'estoque'}
              onChange={(e) =>
                onFilter({
                  ...filter,
                  availability:
                    e.target.value === 'estoque' ? undefined : (e.target.value as 'todos' | 'esgotados'),
                })
              }
            >
              <option value="estoque">Em estoque</option>
              <option value="todos">Todas as disponibilidades</option>
              <option value="esgotados">Esgotados</option>
            </select>
          </label>
          <label>
            Marca
            <select
              value={filter.brand || ''}
              onChange={(e) => onFilter({ ...filter, brand: e.target.value || undefined })}
            >
              <option value="">Todas as marcas</option>
              {brands.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
          <label>
            Categoria
            <select
              value={filter.category || ''}
              onChange={(e) => onFilter({ ...filter, category: e.target.value || undefined })}
            >
              <option value="">Todas as categorias</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Cor, tamanho ou modelo
            <select
              value={filter.variation || ''}
              onChange={(e) => onFilter({ ...filter, variation: e.target.value || undefined })}
            >
              <option value="">Todas as variações</option>
              {variations.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
      </details>
      <div className="mp-shelves" aria-label="Coleções da vitrine">
        {(Object.keys(shelfLabels) as Shelf[]).map((s) => (
          <button
            key={s}
            aria-pressed={filter.shelf === s}
            onClick={() => selectShelf(s)}
          >
            {shelfLabels[s]}
          </button>
        ))}
      </div>
      {(filter.category || filter.brand || filter.variation || filter.availability) && (
        <button className="mp-chip" aria-label="Limpar filtro" onClick={clear}>
          {[group?.label, filter.brand, filter.variation, filter.availability && 'Disponibilidade']
            .filter(Boolean)
            .join(' · ')}{' '}
          ×
        </button>
      )}
      {status === 'loading' ? (
        <div className="mp-skeleton" role="status">
          <span className="sr-only">Carregando a vitrine…</span>
          <i />
          <i />
          <i />
          <i />
        </div>
      ) : status === 'error' ? (
        <div className="mp-state" role="status">
          <p>O catálogo está temporariamente indisponível.</p>
          <button className="mp-text-link" onClick={retry}>
            Tentar novamente
          </button>
        </div>
      ) : (
        <>
          <p className="mp-count" role="status">
            {matches.length}{' '}
            {filter.availability
              ? matches.length === 1
                ? 'produto'
                : 'produtos'
              : matches.length === 1
                ? 'produto disponível'
                : 'produtos disponíveis'}
            {filter.shelf === 'mais-vendidos'
              ? ' · vendas concluídas nos últimos 30 dias'
              : filter.shelf === 'novidades'
                ? ' · adicionados nos últimos 30 dias'
                : ''}
          </p>
          {!matches.length && (
            <div className="mp-state">
              <Package />
              {filter.shelf === 'favoritos' && favorites === null && (
                <button className="mp-text-link" onClick={onSignIn}>
                  Entrar para ver favoritos
                </button>
              )}
              <p>
                {filter.shelf === 'visualizados' && !query
                  ? 'Os produtos que você abrir nesta visita aparecem aqui.'
                  : filter.shelf === 'favoritos' && !query
                    ? 'Os favoritos disponíveis da sua conta aparecem aqui.'
                    : query
                      ? 'Nenhum produto encontrado. Tente uma marca ou uma palavra mais curta.'
                      : filter.shelf === 'ofertas'
                        ? 'Nenhuma oferta disponível agora.'
                        : filter.shelf === 'mais-vendidos'
                          ? 'Ainda não há vendas com estoque disponível para este ranking.'
                          : filter.shelf === 'novidades'
                            ? 'Nenhuma novidade com estoque nos últimos 30 dias.'
                            : 'Nenhum produto em estoque para esta seleção.'}
              </p>
              {(query || filter.shelf !== 'catalogo' || group || filter.brand) && (
                <button className="mp-text-link" onClick={clear}>
                  Ver todos os produtos
                </button>
              )}
            </div>
          )}
          <div className="mp-product-grid">
            {matches.slice(0, limit).map((p) => (
              <article className="mp-product" key={p.id}>
                <button
                  type="button"
                  className="mp-product-main"
                  onClick={() => {
                    save(query)
                    onOpen(p)
                  }}
                  aria-haspopup="dialog"
                >
                  <span className="mp-product-photo">
                    {p.imageUrl && !failedImages.has(p.id) ? (
                      <img
                        src={p.imageUrl}
                        alt=""
                        loading="lazy"
                        width="240"
                        height="200"
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((s) => new Set(s).add(p.id))}
                      />
                    ) : (
                      <Package aria-hidden="true" />
                    )}
                    {hasOffer(p) && (
                      <small>
                        <Tag />
                        Oferta
                      </small>
                    )}
                  </span>
                  <span className="mp-product-body">
                    <small>{p.marca && p.marca !== SEM_MARCA ? p.marca : p.categoria}</small>
                    <strong>{p.nome}</strong>
                    <span>
                      {hasOffer(p) && <del>{money(p.preco)}</del>} <b>{money(price(p))}</b>
                    </span>
                    <small>
                      {!available(p)
                        ? 'Esgotado'
                        : p.variantes?.length
                          ? p.variantes.length + ' variações'
                          : 'Disponível'}
                    </small>
                  </span>
                </button>
                {favorites && (
                  <button
                    type="button"
                    className="mp-fav"
                    aria-pressed={favorites.has(p.id)}
                    aria-label={'Favoritar ' + p.nome}
                    disabled={favoriteBusy}
                    onClick={() => onFavorite(p)}
                  >
                    <Heart fill={favorites.has(p.id) ? 'currentColor' : 'none'} />
                  </button>
                )}
              </article>
            ))}
          </div>
          {matches.length > limit && (
            <button className="mp-btn mp-light" onClick={() => setLimit(limit + 12)}>
              Mostrar mais produtos
            </button>
          )}
        </>
      )}
    </section>
  )
}
