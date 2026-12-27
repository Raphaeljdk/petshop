'use client'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import {
  CalendarDays,
  BookOpen,
  ChevronRight,
  CreditCard,
  HeartHandshake,
  Pause,
  PawPrint,
  Play,
  ShoppingBag,
  Truck,
} from 'lucide-react'
import { useOperacao } from '@/hooks/use-operacao'
import { avisoPadrao } from '@/lib/operacao-policy'
import Image from 'next/image'
import { bannerIds } from '@/lib/carousel-policy'
import { clickBanner, viewBanner } from '@/lib/carousel-measurement'
import { useStoreMotion } from './StoreMotion'
import type { Shelf, ShopProduct } from '@/lib/storefront-catalog'
const art = '/images/vitrine/'
const props = [
  { image: 'osso', label: 'Ver petiscos', category: 'petiscos' },
  { image: 'frasco', label: 'Ver higiene e beleza', category: 'higiene' },
  { image: 'tigela', label: 'Ver alimentação', category: 'alimentacao' },
  { image: 'corda', label: 'Ver brinquedos', category: 'brinquedos' },
]
const slides = [
  {
    label: 'Bem-vindo à Matilha',
    title: 'Cuidado completo para o seu pet,',
    accent: 'em um só lugar!',
    description: 'Produtos, banho e tosa e muito carinho para quem faz parte da sua família.',
    action: 'Comprar produtos',
    shelf: 'catalogo',
  },
  {
    label: 'Boutique Matilha Prado',
    title: 'Descobertas para o',
    accent: 'dia a dia do pet.',
    description: 'Conheça os itens que chegaram à boutique nos últimos 30 dias.',
    action: 'Ver novidades',
    shelf: 'novidades',
  },
  {
    label: 'Spa da Matilha',
    title: 'Hora de relaxar,',
    accent: 'do banho às patas.',
    description: 'Conheça os cuidados da equipe e consulte o melhor horário para seu pet.',
    action: 'Conhecer serviços',
    shelf: 'catalogo',
  },
  { label: 'Blog da Matilha', title: 'Dicas para cuidar', accent: 'de quem você ama.', description: 'Descubra cuidados, curiosidades e novidades para o dia a dia do seu pet.', action: 'Ler o blog', shelf: 'catalogo' },
] as const
export function StoreHero({
  paused,
  onPause,
  onShop,
  onBook,
  onSpa,
  onBlog,
  categories,
  edition,
  productFor,
  onProduct,
}: {
  paused: boolean
  onPause: () => void
  onShop: (s: Shelf, c?: string) => void
  onBook: () => void
  onSpa: () => void
  onBlog: () => void
  edition?: import('@/lib/storefront-content').ShopInfo['edition']
  categories: Set<string>
  productFor: (slot: string) => ShopProduct | undefined
  onProduct: (p: ShopProduct) => void
}) {
  const [carouselVisible, setCarouselVisible] = useState(false)
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  const frame = useStoreMotion<HTMLElement>(paused)
  const config=useOperacao()
  const [slide, setSlide] = useState(-1)
  useEffect(()=>{if(!config.avisoAtivo)setSlide(v=>v===-1?0:v)},[config.avisoAtivo])
  const notice=slide===-1&&config.avisoAtivo
  const [reaction, setReaction] = useState<string | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const fill = useRef<HTMLSpanElement>(null)
  const elapsed = useRef(0)
  const touch = useRef<{x:number; y:number} | null>(null)
  const ignoreClick = useRef(false)
  const [touching, setTouching] = useState(false)
  // Banner rotation is independent of the decorative Husky animation and device speed.
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let visible = true
    const sync = () => setCarouselVisible(visible && !document.hidden && !reduce.matches)
    const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    }) : null
    observer?.observe(el)
    document.addEventListener('visibilitychange', sync)
    reduce.addEventListener('change', sync)
    sync()
    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', sync)
      reduce.removeEventListener('change', sync)
    }
  }, [frame])
  useEffect(() => {
    elapsed.current = 0
    if (fill.current) fill.current.style.transform = 'scaleX(0)'
  }, [slide])
  useEffect(() => {
    if (!carouselVisible || paused || keyboardFocus || touching) return
    const start = performance.now()
    const previous = elapsed.current
    let id = 0
    function draw(now:number) {
      const duration = previous + now - start
      if (fill.current) fill.current.style.transform = 'scaleX(' + Math.min(1, duration / 7000) + ')'
      if (duration >= 7000) setSlide(current => current===slides.length-1?(config.avisoAtivo?-1:0):current+1)
      else id = requestAnimationFrame(draw)
    }
    id = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(id)
      elapsed.current = previous + performance.now() - start
    }
  }, [carouselVisible, paused, keyboardFocus, touching, slide, config.avisoAtivo])
  useEffect(() => {
    const el = frame.current
    if (!el || !('IntersectionObserver' in window)) return
    let visible = false
    let timeout: ReturnType<typeof setTimeout>
    function measure() {
      clearTimeout(timeout)
      if (slide>=0 && visible && !document.hidden) timeout = setTimeout(() => viewBanner(bannerIds[slide]), 1000)
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.5
      measure()
    }, {threshold:[0, 0.5]})
    observer.observe(el)
    document.addEventListener('visibilitychange', measure)
    window.addEventListener('matilha:preferencias-medicao', measure)
    return () => {
      clearTimeout(timeout)
      observer.disconnect()
      document.removeEventListener('visibilitychange', measure)
      window.removeEventListener('matilha:preferencias-medicao', measure)
    }
  }, [frame, slide])
  const objects =
    slide === 1
      ? props.map((p) =>
          p.image === 'osso' ? { image: 'acessorios', category: 'acessorios', label: 'Ver acessórios' } : p,
        )
      : props
  function greet() {
    if (frame.current?.dataset.motion !== 'true') return
    clearTimeout(timer.current)
    setReaction('carinho')
    timer.current = setTimeout(() => setReaction(null), 850)
  }
  const base = slides[Math.max(0,slide)]
  const current = slide === 0 && edition ? { ...base, label:edition.badge||base.label, title:edition.headline||base.title, accent:edition.accent||base.accent, description:edition.description||base.description, shelf:edition.shelf } : base
  function follow(e: PointerEvent<HTMLElement>) {
    const node = stage.current
    if (!node || frame.current?.dataset.motion !== 'true' || e.pointerType !== 'mouse') return
    const box = e.currentTarget.getBoundingClientRect()
    node.style.setProperty('--tilt', ((e.clientX - box.left) / box.width - 0.5) * 1.4 + 'deg')
    node.style.setProperty('--light-x', Math.round((100 * (e.clientX - box.left)) / box.width) + '%')
    node.style.setProperty('--look-x', ((e.clientX - box.left) / box.width - 0.5) * 12 + 'px')
    node.style.setProperty('--look-y', ((e.clientY - box.top) / box.height - 0.5) * 7 + 'px')
  }
  function reset() {
    stage.current?.style.removeProperty('--tilt')
    stage.current?.style.removeProperty('--light-x')
    stage.current?.style.removeProperty('--look-x')
    stage.current?.style.removeProperty('--look-y')
    setReaction(null)
  }
  return (
    <section
      ref={frame}
      id="inicio"
      className="mp-hero"
      aria-label="Destaques da Matilha Prado"
      onTouchStart={event => {
        ignoreClick.current = false
        const point = event.touches[0]
        touch.current = event.touches.length === 1 ? {x:point.clientX, y:point.clientY} : null
        setTouching(true)
      }}
      onTouchCancel={() => { touch.current = null; setTouching(false) }}
      onTouchEnd={event => {
        const start = touch.current
        touch.current = null
        setTouching(event.touches.length > 0)
        if (!start || event.touches.length) return
        const point = event.changedTouches[0]
        const dx = point.clientX - start.x
        if (Math.abs(dx) < 45 || Math.abs(dx) < 1.5 * Math.abs(point.clientY - start.y)) return
        ignoreClick.current = true
        setSlide(current => {const first=config.avisoAtivo?-1:0;const next=current+(dx<0?1:-1);return next<first?slides.length-1:next>=slides.length?first:next})
      }}
      onClickCapture={event => {
        if (ignoreClick.current && event.detail > 0) { event.preventDefault(); event.stopPropagation() }
        ignoreClick.current = false
      }}
      onPointerMove={follow}
      onPointerLeave={reset}
      onFocusCapture={event => setKeyboardFocus(event.target.matches(':focus-visible'))}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false)
      }}
    >
      <div className="mp-wrap mp-hero-grid">
        {notice ? <div className="col-span-full w-full py-6" role="status">
          {config.titulo==='AVISO IMPORTANTE'&&config.mensagem===avisoPadrao?<>
           <Image className="hidden sm:block mx-auto h-auto w-full max-w-4xl rounded-2xl" src="/images/vitrine/aviso-importante.png" width={1536} height={1024} priority alt={config.titulo+'. '+config.mensagem+' Matilha Prado.'}/>
           <div className="sm:hidden rounded-2xl border border-orange-200 bg-orange-50 px-6 py-9 text-stone-900"><p className="text-xs uppercase tracking-widest">Matilha Prado</p><h1 className="!text-3xl !font-bold !my-5">{config.titulo}</h1><p className="whitespace-pre-line text-lg leading-relaxed">{config.mensagem}</p></div>
          </>:<div className="rounded-2xl border border-orange-200 bg-orange-50 p-7 sm:p-12 text-stone-900"><p className="text-sm uppercase tracking-widest">Matilha Prado</p><h1 className="!text-3xl sm:!text-5xl !my-6">{config.titulo}</h1><p className="max-w-3xl whitespace-pre-line text-lg sm:text-2xl leading-relaxed">{config.mensagem}</p></div>}
          {config.retorno&&<p className="mt-3 text-center text-sm">Previsão de retorno: {new Date(config.retorno).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}. Sujeita à confirmação da equipe.</p>}
        </div>:<><div className="mp-hero-copy" key={current.label}>
          <div className="mp-label">
            <PawPrint fill="currentColor" />
            {current.label}
          </div>
          <h1>
            {current.title} <em>{current.accent}</em>
          </h1>
          <p>{current.description}</p>
          <div className="mp-actions">
            <button
              className="mp-btn mp-orange"
              onClick={() => {
                clickBanner(bannerIds[slide], slide === 3 ? 'blog' : slide === 2 ? 'servicos' : 'loja')
                if (slide === 3) onBlog()
                else if (slide === 2) onSpa()
                else onShop(current.shelf)
              }}
            >
              {slide === 3 ? <BookOpen /> : <ShoppingBag />}
              {current.action}
            </button>
            <button disabled={config.suspenso} className="mp-btn mp-outline disabled:opacity-60" onClick={() => { clickBanner(bannerIds[slide], 'agenda'); onBook() }}>
              <CalendarDays />
              {config.suspenso?'Agendamentos suspensos':'Agendar banho e tosa'}
            </button>
          </div>
          <div className="mp-hero-trust">
            <span>
              <Truck />
              Entrega por CEP
            </span>
            <span>
              <HeartHandshake />
              Cuidado em família
            </span>
            <span>
              <CreditCard />
              Mercado Pago
            </span>
          </div>
        </div>
        <div className="mp-stage" ref={stage} data-reaction={reaction || ''}>
          <div className="mp-orbit" aria-hidden="true" />
          <div className="mp-sparks" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="mp-plinth" aria-hidden="true" />
          <div className="mp-husky-look">
            <div className="mp-husky-welcome">
              <div className="mp-husky">
                <img
                  src={art + 'husky-400.webp'}
                  srcSet={art + 'husky-400.webp 400w, ' + art + 'husky-760.webp 760w'}
                  sizes="(max-width:600px) 300px, 480px"
                  width="760"
                  height="760"
                  alt="Mascote husky da Matilha Prado, de olhos azuis e bandana preta com a pata laranja"
                  fetchPriority="high"
                />
                <i className="mp-chest" aria-hidden="true" />
                <span className="mp-features" aria-hidden="true">
                  <i className="mp-head" />
                  <i className="mp-ear left" aria-hidden="true" />
                  <i className="mp-ear right" aria-hidden="true" />
                  <i className="mp-lid left" aria-hidden="true" />
                  <i className="mp-lid right" aria-hidden="true" />
                </span>
              </div>
            </div>
          </div>
          <button type="button" className="mp-greet" onClick={greet} aria-label="Fazer carinho no Husky" />
          {objects.map((p) => {
            const linked = productFor(p.image)
            return linked || categories.has(p.category) ? (
              <button
                type="button"
                key={p.image}
                className={'mp-prop ' + p.image}
                aria-label={linked ? 'Ver ' + linked.nome : p.label}
                onFocus={() => setReaction(p.image)}
                onBlur={reset}
                onPointerEnter={() => setReaction(p.image)}
                onPointerLeave={() => setReaction(null)}
                onClick={() => { clickBanner(bannerIds[slide], 'loja'); if (linked) onProduct(linked); else onShop('catalogo', p.category) }}
              >
                <img src={linked?.imageUrl || art + p.image + '.webp'} alt="" width="160" height="160" />
              </button>
            ) : (
              <span
                key={p.image}
                className={'mp-prop ' + p.image}
                onPointerEnter={() => setReaction(p.image)}
                onPointerLeave={() => setReaction(null)}
                aria-hidden="true"
              >
                <img src={art + p.image + '.webp'} alt="" width="160" height="160" />
              </span>
            )
          })}
        </div>
        </>}<div className="mp-slide-nav" aria-label="Escolher destaque">
          {config.avisoAtivo&&<button type="button" onClick={()=>setSlide(-1)} aria-label="Aviso importante" aria-current={notice?'true':undefined}><i aria-hidden="true">{notice&&<span ref={fill}/>}</i></button>}
          {slides.map((s, i) => (
            <button
              type="button"
              key={s.label}
              onClick={() => setSlide(i)}
              aria-label={s.label}
              aria-current={slide === i ? 'true' : undefined}
            >
              <i aria-hidden="true">{slide === i && <span ref={fill} />}</i>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="mp-motion-control"
          hidden={edition?.motion === 'estatico'}
          onClick={onPause}
          aria-label={paused ? 'Ativar animações' : 'Pausar animações'}
          aria-pressed={paused}
        >
          {paused ? <Play /> : <Pause />}
        </button>
        {slide > 0 && (
          <div className="mp-prints" key={slide} aria-hidden="true">
            <PawPrint />
            <PawPrint />
            <PawPrint />
          </div>
        )}
      </div>
    </section>
  )
}
export function SpaBanner({ paused, onOpen }: { paused: boolean; onOpen: () => void }) {
  const ref = useStoreMotion<HTMLElement>(paused)
  return (
    <section ref={ref} className="mp-spa-banner" aria-label="Spa pet e banho">
      <img
        className="mp-spa-photo"
        alt="Ilustração do husky da Matilha em um banho de espuma"
        src={art + 'banho-520.webp'}
        srcSet={art + 'banho-520.webp 520w, ' + art + 'banho-900.webp 900w'}
        sizes="(max-width:600px) 60vw, 610px"
        loading="lazy"
        width="900"
        height="600"
      />
      <div className="mp-bubbles" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <b />
        <b />
      </div>
      <div className="mp-spa-copy">
        <span className="mp-label">
          <PawPrint />
          Banho e tosa
        </span>
        <h2>
          Seu pet merece <em>esse carinho.</em>
        </h2>
        <p>Banho com produtos Hydra e cuidados para cada pelagem.</p>
        <button className="mp-btn mp-white" onClick={onOpen}>
          Conhecer serviços <ChevronRight />
        </button>
      </div>
    </section>
  )
}
