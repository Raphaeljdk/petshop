'use client'
import { useRef, useState } from 'react'
import {
  ChevronLeft,
  Cat,
  ChevronRight,
  Dog,
  BookOpen,
  Shirt,
  Package,
  PawPrint,
  Scissors,
  Sparkles,
  Store,
} from 'lucide-react'
import { findKongClassicImage, SEM_MARCA } from '@/lib/product-brands'
import type { ShopGroup, ShopProduct } from '@/lib/storefront-catalog'
const referenceMarks = new Map([
  ['Alecrim Pet', 'alecrim'],
  ['Arm & Hammer', 'arm-hammer'],
  ['Bonito pra Cachorro', 'bonito'],
  ['Great Pet', 'great-pet'],
  ['Zee.Dog', 'zeedog'],
])
function markFor(brand: string) {
  return /^zee[ .-]?dog$/i.test(brand) ? 'zeedog' : referenceMarks.get(brand)
}
export function CategoryNav({
  groups,
  loading,
  offers,
  onSelect,
  onServices,
  onOffers,
}: {
  groups: ShopGroup[]
  loading: boolean
  offers: boolean
  onSelect: (id: string) => void
  onServices: () => void
  onOffers: () => void
}) {
  const [all, setAll] = useState(false)
  const top = loading ? [] : all ? groups : groups.slice(0, offers ? 4 : 5)
  return (
    <section className="mp-section" id="categorias" aria-labelledby="category-title">
      <div className="mp-heading">
        <PawPrint className="mp-heading-icon" />
        <div>
          <h2 id="category-title">Explore por categoria</h2>
          <p>Encontre o que o seu pet precisa.</p>
        </div>
        {groups.length > (offers ? 4 : 5) && (
          <button className="mp-text-link" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? 'Ver menos' : 'Ver todas as categorias'}
            <ChevronRight />
          </button>
        )}
      </div>
      <div className={all ? "mp-tiles expanded" : "mp-tiles"} aria-busy={loading}>
        {loading &&
          Array.from({ length: 6 }, (_, index) => (
            <span key={index} className="mp-tile mp-tile-loading" aria-hidden="true" />
          ))}
        {top.map((g) => (
          <button className="mp-tile" key={g.id} onClick={() => onSelect(g.id)}>
            {g.art ? (
              <img
                alt=""
                width="90"
                height="70"
                src={'/images/vitrine/' + g.art + '.webp'}
                loading="lazy"
              />
            ) : g.id === 'cachorros' ? (
              <Dog />
            ) : g.id === 'gatos' ? (
              <Cat />
            ) : g.id === 'personalizaveis' ? (
              <Sparkles />
            ) : g.id === 'roupas' ? (
              <Shirt />
            ) : g.id === 'manuais' ? (
              <BookOpen />
            ) : (
              <Package />
            )}
            <span>{g.label}</span>
          </button>
        ))}
        {!loading && offers && (
          <button className="mp-tile" onClick={onOffers}>
            <img src="/images/vitrine/ofertas.webp" alt="" width="90" height="70" loading="lazy" />
            <span>Ofertas especiais</span>
          </button>
        )}
        {!loading && (
          <button className="mp-tile" onClick={onServices}>
            <Scissors />
            <span>Banho e tosa</span>
          </button>
        )}
      </div>
    </section>
  )
}
export function BrandNav({
  products,
  onSelect,
}: {
  products: ShopProduct[]
  onSelect: (b: string) => void
}) {
  const [all, setAll] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  const brands = new Map<string, string | null>()
  for (const product of products) {
    const name = product.marca
    if (name && name !== SEM_MARCA && (!brands.has(name) || !brands.get(name)))
      brands.set(name, product.imageUrl)
  }
  if (brands.has('Kong')) brands.set('Kong', findKongClassicImage(products))
  const list = [...brands.keys()].sort((a, b) =>
    Number(Boolean(markFor(b))) - Number(Boolean(markFor(a))) || a.localeCompare(b, 'pt-BR'),
  )
  function scroll(direction: number) {
    const el = track.current
    if (!el) return
    const end = el.scrollWidth - el.clientWidth
    const next =
      direction > 0 && el.scrollLeft >= end - 2
        ? 0
        : direction < 0 && el.scrollLeft < 2
          ? end
          : el.scrollLeft + direction * el.clientWidth * 0.8
    el.scrollTo({
      left: next,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  return (
    <section id="marcas" className="mp-section" aria-labelledby="brands-title">
      <div className="mp-heading">
        <Store className="mp-heading-icon" />
        <div>
          <h2 id="brands-title">Nossas marcas</h2>
          <p>Marcas que você encontra na boutique.</p>
        </div>
        {list.length > 5 && (
          <button className="mp-text-link" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? 'Ver menos' : 'Ver todas'}
            <ChevronRight />
          </button>
        )}
      </div>
      <div className="mp-brand-frame">
        {!all && list.length > 1 && (
          <button className="mp-brand-arrow" aria-label="Marcas anteriores" onClick={() => scroll(-1)}>
            <ChevronLeft />
          </button>
        )}
        <div className={all ? 'mp-brands expanded' : 'mp-brands carousel'} ref={track}>
          {list.map((b) => (
            <button key={b} className="mp-brand" aria-label={b} onClick={() => onSelect(b)}>
              {markFor(b) ? (
                <img
                  className="mp-brand-mark"
                  src={'/images/vitrine/marcas/' + markFor(b) + '.webp'}
                  alt=""
                  loading="lazy"
                  width="134"
                  height="70"
                />
              ) : brands.get(b) ? (
                <img
                  src={brands.get(b)!}
                  alt=""
                  loading="lazy"
                  width="46"
                  height="46"
                  onError={(e) => {
                    e.currentTarget.hidden = true
                  }}
                  referrerPolicy="no-referrer"
                />
              ) : (
                <Package />
              )}
              {!markFor(b) && <strong>{b}</strong>}
            </button>
          ))}
        </div>
        {!all && list.length > 1 && (
          <button className="mp-brand-arrow" aria-label="Próximas marcas" onClick={() => scroll(1)}>
            <ChevronRight />
          </button>
        )}
      </div>
    </section>
  )
}
