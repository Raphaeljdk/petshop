'use client'
import {HuskyAssistant} from '@/components/husky/HuskyAssistant'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, House, MessageCircle, Search, ShoppingBag, ShoppingCart, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import dynamic from 'next/dynamic'
import type { AccountMode, AccountRole } from '@/components/auth/AccountForm'
import { useAuth } from '@/components/providers/AuthProvider'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { matilhaWhatsAppUrl } from '@/lib/matilha-contact'
import { ClientBlog } from '@/components/cliente-portal/ClientBlog'
import { StoreMenu } from '@/components/landing/StoreMenu'
import { PublicProducts, type ShopFilter } from '@/components/landing/PublicProducts'
import { CategoryNav, BrandNav } from '@/components/landing/ShopNavigation'
import { StoreHero } from '@/components/landing/StoreHero'
import { Campaigns, CareDetails } from '@/components/landing/StoreCare'
import { StoreFooter } from '@/components/landing/StoreFooter'
import { useStoreEntrances } from '@/components/landing/StoreMotion'
import { useStoreFeed } from '@/components/landing/useStoreFeed'
import { available, catalogGroups, type Shelf, type ShopProduct } from '@/lib/storefront-catalog'
import { activeSeason, seasonalCampaigns, type ShopInfo } from '@/lib/storefront-content'
import { rememberIntent, type ShopIntent } from '@/lib/storefront-intent'
import { SEM_MARCA } from '@/lib/product-brands'
import './storefront.css'

const AccountExperience = dynamic(() =>
  import('@/components/auth/AccountExperience').then((m) => m.AccountExperience),
)
const ProductDetailsDialog = dynamic(() =>
  import('@/components/products/ProductDetailsDialog').then((m) => m.ProductDetailsDialog),
)
const noIds: string[] = []
const empty: ShopProduct[] = []
const nav = [
  ['Loja', 'produtos'],
  ['Banho e Tosa', 'servicos'],
  ['Planos', 'planos'],
  ['Marcas', 'marcas'],
  ['Ofertas', 'ofertas'],
] as const
function moveTo(id: string, focus = false) {
  const el = document.getElementById(id)
  if (!el) return
  if (focus) {
    if (!el.hasAttribute('tabindex') && !el.matches('input,button,a')) el.tabIndex = -1
    el.focus({ preventScroll: true })
  }
  el.scrollIntoView({
    block: 'start',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
export function AuthScreen({ initialProductId, editorialPreview }: { initialProductId?: string; editorialPreview?: ShopInfo['edition'] } = {}) {
  const { sessao, loading } = useAuth()
  const catalog = useStoreFeed<ShopProduct[]>('/api/public/produtos')
  const info = useStoreFeed<ShopInfo>('/api/public/vitrine')
  const products = useMemo(
    () => (Array.isArray(catalog.data) ? catalog.data.filter(available) : empty),
    [catalog.data],
  )
  const edition = editorialPreview ?? info.data?.edition
  const groups = useMemo(() => {
    const groups = catalogGroups(products)
    if (!edition?.categoryOrder.length) return groups
    const index = new Map(edition.categoryOrder.map((key,i) => [key,i]))
    return groups.sort((a,b) => (index.get(a.id) ?? Infinity) - (index.get(b.id) ?? Infinity))
  }, [products, edition])
  const hidden = edition?.hidden || []
  const [viewed, setViewed] = useState<string[]>([])
  const categoryIds = useMemo(() => new Set(groups.map((g) => g.id)), [groups])
  const [filter, setFilter] = useState<ShopFilter>({ shelf: 'catalogo' })
  const [revision, setRevision] = useState(0)
  const [initialVariant, setInitialVariant] = useState<string>()
  const [product, setProduct] = useState<ShopProduct | null>(null)
  const [favoriteIds, setFavoriteIds] = useState<Set<string> | null>(null)
  const [favoriteBusy, setFavoriteBusy] = useState(false)
  const [dialog, setDialog] = useState(false)
  const [mode, setMode] = useState<AccountMode>('login')
  const [role, setRole] = useState<AccountRole>('CLIENTE')
  const [busy, setBusy] = useState(false)
  const [paused, setPaused] = useState(false)
  const still = paused || edition?.motion === 'estatico'
  useStoreEntrances(still)
  const [activeNav, setActiveNav] = useState('inicio')
  const trigger = useRef<HTMLElement | null>(null)
  const requested = useRef(false)
  const started = useRef(false)
  useEffect(() => {
    try {
      const ids = JSON.parse(sessionStorage.getItem('matilha:vitrine:visualizados:v1') || '[]')
      if (Array.isArray(ids)) setViewed(ids.filter((id) => typeof id === 'string').slice(0, 12))
    } catch {}
  }, [])
  const productId = product?.id
  useEffect(() => {
    if (!productId) return
    setViewed((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 12)
      try {
        sessionStorage.setItem('matilha:vitrine:visualizados:v1', JSON.stringify(next))
      } catch {}
      return next
    })
  }, [productId])
  const isClient = sessao.user?.role === 'CLIENTE'
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActiveNav(e.target.id)
      },
      { rootMargin: '-5% 0px -60% 0px' },
    )
    for (const id of [
      'inicio',
      'categorias',
      'produtos',
      'planos',
      'servicos',
      'marcas',
      'blog',
      'depoimentos',
      'nossa-historia',
      'contato',
    ]) {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!isClient) {
      setFavoriteIds(null)
      return
    }
    const controller = new AbortController()
    fetch('/api/cliente/preferencias', { cache: 'no-store', signal: controller.signal })
      .then(async (r) => (r.ok ? r.json() : null))
      .then((rows) => {
        if (Array.isArray(rows) && !controller.signal.aborted)
          setFavoriteIds(new Set(rows.filter((p) => p.favorite).map((p) => p.produtoId)))
      })
      .catch(() => {})
    return () => controller.abort()
  }, [isClient, sessao.user?.id])
  useEffect(() => {
    if (!loading && sessao.autenticado && requested.current && location.pathname.startsWith('/loja'))
      location.assign('/')
  }, [loading, sessao.autenticado])
  useEffect(() => {
    if (started.current || catalog.status === 'loading') return
    const params = new URLSearchParams(location.search)
    const id = initialProductId || params.get('produto'),
      campaign = params.get('campanha')
    if (id && catalog.status === 'error') return
    if (campaign && info.status === 'loading' && !editorialPreview) return
    started.current = true
    if (id) {
      const match = catalog.data?.find((p) => p.id === id || p.variantes?.some((v) => v.id === id))
      if (match) {
        setProduct(match)
        setInitialVariant(id)
      } else {
        moveTo('produtos', true)
        toast.info('Este produto saiu da vitrine.')
      }
    } else if (campaign) {
      const season = edition?.theme || activeSeason()
      const shelf = edition && campaign === edition.id ? edition.shelf : season && campaign === season ? seasonalCampaigns[season].destination : campaign
      if (shelf === 'novidades' || shelf === 'ofertas' || shelf === 'catalogo') {
        setFilter({ shelf })
        moveTo('produtos', true)
      }
    }
  }, [catalog.status, catalog.data, initialProductId, edition, editorialPreview, info.status])
  function account(
    intent: ShopIntent = { destination: 'perfil' },
    m: AccountMode = 'login',
    r: AccountRole = 'CLIENTE',
  ) {
    trigger.current = document.activeElement as HTMLElement
    rememberIntent(r === 'CLIENTE' ? intent : null)
    if (sessao.autenticado) {
      location.assign('/')
      return
    }
    requested.current = true
    setMode(m)
    setRole(r)
    setDialog(true)
  }
  async function favorite(p: ShopProduct) {
    if (favoriteBusy || !favoriteIds) return
    const liked = !favoriteIds.has(p.id)
    setFavoriteBusy(true)
    try {
      const response = await fetch('/api/cliente/preferencias', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ produtoId: p.id, favorite: liked }),
      })
      if (!response.ok) throw new Error()
      setFavoriteIds((before) => {
        const next = new Set(before)
        if (liked) next.add(p.id)
        else next.delete(p.id)
        return next
      })
    } catch {
      toast.error('Não foi possível atualizar seus favoritos.')
    } finally {
      setFavoriteBusy(false)
    }
  }
  function shop(shelf: Shelf = 'catalogo', category?: string, brand?: string) {
    setFilter({ shelf, category, brand })
    setRevision((n) => n + 1)
    requestAnimationFrame(() => moveTo('produtos', true))
  }
  function search() {
    moveTo('mp-search', true)
  }
  function book() {
    account({ destination: 'agendamentos' })
  }
  function navTo(id: string) {
    if (id === 'marcas' && hidden.includes('marcas') || id === 'categorias' && hidden.includes('categorias')) shop()
    else if(id === 'servicos' && hidden.includes('banho')) book()
    else if(id === 'planos' && hidden.includes('planos')) account({destination:'planos'})
    else if (id === 'ofertas') shop('ofertas')
    else if (id === 'produtos') shop()
    else moveTo(id, true)
  }
  const related = product
    ? products
        .filter(
          (p) =>
            p.id !== product.id &&
            (p.categoria === product.categoria ||
              (p.marca && p.marca !== SEM_MARCA && p.marca === product.marca)),
        )
        .slice(0, 4)
    : []
  return (
    <div className="mp-store" data-tema={edition?.theme} data-intensidade={edition?.motion}>
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <header className="mp-header">
        <div className="mp-wrap">
          <a className="mp-home-link" href="#inicio" aria-label="Matilha Prado, início">
            <img className="mp-official-logo" src="/images/vitrine/logo-oficial.webp" alt="Matilha Prado" width="150" height="196" />
          </a>
          <nav className="mp-nav" aria-label="Navegação principal">
            {nav.filter(([,id]) => !(id === 'marcas' && hidden.includes('marcas') || id === 'servicos' && hidden.includes('banho') || id === 'planos' && hidden.includes('planos'))).map(([name, id]) => (
              <button
                key={id}
                aria-current={
                  id === activeNav || (id === 'produtos' && activeNav === 'inicio') ? 'location' : undefined
                }
                onClick={() => navTo(id)}
              >
                {name}
              </button>
            ))}
          </nav>
          <div className="mp-tools">
            <StoreMenu
              hidden={hidden.map(s=>s==='banho'?'servicos':s)}
              navigate={navTo}
              register={
                !sessao.autenticado ? () => account({ destination: 'perfil' }, 'cadastro') : undefined
              }
            />
            {!sessao.autenticado && (
              <button
                className="mp-register"
                onClick={() => account({ destination: 'perfil' }, 'cadastro')}
              >
                Cadastrar
              </button>
            )}
            <button aria-label="Buscar produtos" onClick={search}>
              <Search />
            </button>
            <button aria-label="Minha conta" onClick={() => account()}>
              <UserRound />
            </button>
            <button aria-label="Abrir carrinho" onClick={() => account({ destination: 'carrinho' })}>
              <ShoppingCart />
            </button>
          </div>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <p role="status" className="bg-amber-50 px-4 py-3 text-center text-sm font-semibold text-amber-950">Agendamento temporariamente indisponível.</p>
        <StoreHero
          paused={still}
          edition={edition}
          onPause={() => setPaused((v) => !v)}
          onShop={shop}
          onBook={book}
          onSpa={() => navTo('servicos')}
          onBlog={() => hidden.includes('blog') ? account({destination:'blog'}) : navTo('blog')}
          categories={categoryIds}
          productFor={(slot) => products.find((p) => p.id === (edition?.mascotProducts[slot] || info.data?.mascotProducts?.[slot]))}
          onProduct={setProduct}
        />
        <div className="mp-wrap mp-body">
          {!hidden.includes('categorias') && <CategoryNav
            groups={groups}
            loading={catalog.status === 'loading'}
            offers={products.some(
              (p) => p.precoPromo != null && p.precoPromo > 0 && p.precoPromo < p.preco,
            )}
            onSelect={(id) => shop('catalogo', id)}
            onOffers={() => shop('ofertas')}
            onServices={() => navTo('servicos')}
          />}
          {!hidden.includes('marcas') && <BrandNav products={products} onSelect={(b) => shop('catalogo', undefined, b)} />}
          {!hidden.includes('campanha') && <Campaigns info={info.data} edition={edition} product={products.find(p=>p.id===edition?.bannerProductId)} onProduct={setProduct} onShop={shop} />}
          <PublicProducts
            key={revision}
            products={Array.isArray(catalog.data) ? catalog.data : empty}
            viewed={viewed}
            featured={edition?.featured.length ? edition.featured : info.data?.featured || noIds}
            onSignIn={() => account({ destination: 'loja' })}
            groups={groups}
            filter={filter}
            onFilter={setFilter}
            status={catalog.status}
            retry={catalog.retry}
            onOpen={setProduct}
            favorites={favoriteIds}
            onFavorite={favorite}
            favoriteBusy={favoriteBusy}
          />
          <CareDetails hidden={hidden} paused={still} onSection={navTo}
            info={info.data}
            loading={info.status === 'loading'}
            retry={info.retry}
            onBook={book}
            onPlan={(id) => account({ destination: 'planos', id })}
          />
          {!hidden.includes('blog') && <section id="blog" className="mp-section">
            <ClientBlog
              publicView
              onShop={() => shop()}
              onBook={book}
              onProduct={(id) => {
                const p = products.find((p) => p.id === id || p.variantes?.some((v) => v.id === id))
                if (p) setProduct(p)
                else shop()
              }}
            />
          </section>}
          <HuskyAssistant onAccount={()=>account()} onAgenda={book}/>
          <StoreFooter
            onRegister={() => account({ destination: 'perfil' }, 'cadastro')}
            onStaff={() => account({ destination: 'perfil' }, 'login', 'ADMIN')}
            onStaffRegister={() => account({ destination: 'perfil' }, 'cadastro', 'ADMIN')}
          />
        </div>
      </main>
      <nav className="mp-bottom" aria-label="Atalhos no celular">
        <button
          aria-current={activeNav === 'inicio' ? 'location' : undefined}
          onClick={() => moveTo('inicio', true)}
        >
          <House />
          Início
        </button>
        <button aria-current={activeNav === 'produtos' ? 'location' : undefined} onClick={() => shop()}>
          <ShoppingBag />
          Produtos
        </button>
        <button onClick={book}>
          <CalendarDays />
          Agendar
        </button>
        <button onClick={() => account({ destination: 'carrinho' })}>
          <ShoppingCart />
          Carrinho
        </button>
        <button onClick={() => account()}>
          <UserRound />
          Perfil
        </button>
        <a href={matilhaWhatsAppUrl('Olá! Vim pela vitrine da Matilha Prado.')} aria-label="Falar no WhatsApp">
          <MessageCircle /> Ajuda
        </a>
      </nav>
      {product && (
        <ProductDetailsDialog
          storefront
          initialVariant={initialVariant}
          product={product}
          open={!!product}
          related={related}
          onRelated={setProduct}
          onOpenChange={(v) => {
            if (!v) {
              setProduct(null)
              setInitialVariant(undefined)
            }
          }}
          onLoginToBuy={(id) => account({ destination: 'loja', id: id || product?.id })}
          buyLabel={isClient ? 'Comprar na minha conta' : undefined}
        />
      )}
      <Dialog
        open={dialog}
        onOpenChange={(v) => {
          if (!busy) {
            setDialog(v)
            if (!v) {
              requested.current = false
              rememberIntent(null)
            }
          }
        }}
      >
        <DialogContent
          className="account-dialog"
          showCloseButton={!busy}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true })
          }}
        >
          <DialogTitle className="sr-only">Acesso à Matilha Prado</DialogTitle>
          <DialogDescription className="sr-only">Entre ou crie sua conta para continuar.</DialogDescription>
          <AccountExperience
            key={mode + role}
            initialMode={mode}
            initialRole={role}
            onSuccess={() => {
              setDialog(false)
              if (location.pathname.startsWith('/loja')) location.assign('/')
            }}
            onBusyChange={setBusy}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
