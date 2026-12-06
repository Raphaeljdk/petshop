'use client'
import {HuskyAssistant} from '@/components/husky/HuskyAssistant'
import './client-premium.css'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { LogOut, ShoppingCart, CalendarClock, Dog, ShoppingBag, Home, Syringe, BookOpen } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { Confetti } from '@/components/brand/Confetti'
import { ClientStore } from '@/components/cliente-portal/ClientStore'
import { ClientHome } from '@/components/cliente-portal/ClientHome'
import { ClientAgendamentos } from '@/components/cliente-portal/ClientAgendamentos'
import { ClientMeusPets } from '@/components/cliente-portal/ClientMeusPets'
import { ClientMinhasCompras } from '@/components/cliente-portal/ClientMinhasCompras'
import { ClientVacinas } from '@/components/cliente-portal/ClientVacinas'
import { ClientBlog } from '@/components/cliente-portal/ClientBlog'
import { ClientCareHub } from '@/components/cliente-portal/ClientCareHub'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { useAuth } from '@/components/providers/AuthProvider'
import { consumeIntent, type ShopIntent } from '@/lib/storefront-intent'
import { useTabHistory } from '@/hooks/use-tab-history'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { DraggableWhatsAppHelp } from './DraggableWhatsAppHelp'
import { InstallAppCard } from '@/components/pwa/InstallAppCard'
import { ExperienceProvider, portalRequest } from './ExperienceProvider'
import { CustomerClub } from './CustomerClub'
import type { CarrinhoItem, ClientCartUiState } from './ClientStore'

type TabClient = 'inicio' | 'loja' | 'agendamentos' | 'pets' | 'vacinas' | 'compras' | 'blog'

const TABS: { id: TabClient; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'inicio', label: 'Início', icon: Home },
  { id: 'loja', label: 'Loja', icon: ShoppingCart },
  { id: 'agendamentos', label: 'Agendamentos', icon: CalendarClock },
  { id: 'pets', label: 'Meus Pets', icon: Dog },
  { id: 'vacinas', label: 'Vacinas', icon: Syringe },
  { id: 'compras', label: 'Minhas Compras', icon: ShoppingBag },
  { id: 'blog', label: 'Blog', icon: BookOpen },
]

export function ClientPortal() {
  const [entry,setEntry]=useState<{tab:TabClient;intent:ShopIntent|null}|null>(null)
  const initialized=useRef(false)
  useEffect(()=>{
    if(initialized.current)return
    initialized.current=true
    const intent=consumeIntent()
    const mapped:Record<ShopIntent['destination'],TabClient>={perfil:'inicio',loja:'loja',carrinho:'loja',agendamentos:'agendamentos',planos:'pets',indicacao:'pets',blog:'blog'}
    const tab=intent?mapped[intent.destination]:TABS.find(t=>'#'+t.id===location.hash)?.id || 'inicio'
    if(location.hash!=='#'+tab)window.history.replaceState({tab},'',location.pathname+location.search+'#'+tab)
    setEntry({tab,intent})
  },[])
  return entry ? <ExperienceProvider><ClientPortalContent initialTab={entry.tab} initialIntent={entry.intent}/></ExperienceProvider>:null
}

function ClientPortalContent({initialTab,initialIntent}:{initialTab:TabClient;initialIntent:ShopIntent|null}) {
  const [intent,setIntent]=useState(initialIntent)
  const { sessao, logout } = useAuth()
  const { tab, setTab } = useTabHistory<TabClient>(initialTab)
  useEffect(()=>{if(tab!==initialTab)setIntent(null)},[tab,initialTab])
  const [confettiTrigger, setConfettiTrigger] = useState(0)
  const [repeatItems, setRepeatItems] = useState<CarrinhoItem[] | null>(null)
  const [repeating, setRepeating] = useState(false)
  const [cartUi, setCartUi] = useState<ClientCartUiState | null>(null)

  useEffect(() => {
    const url = new URL(window.location.href)
    const linked = url.searchParams.get('google') === 'connected'
    const error = url.searchParams.get('googleError')
    const messages: Record<string, string> = {
      'google-email-different': 'Entre no Google com o mesmo e-mail cadastrado na Matilha Prado.',
      'google-already-linked': 'Esta conta Google já está vinculada a outro acesso.',
      'google-login-required': 'Entre na sua conta antes de vincular o Google.',
      'google-session-expired': 'O vínculo com o Google expirou. Tente novamente.',
      'google-cancelled': 'Vínculo com Google cancelado.',
    }
    if (linked) toast.success('Conta Google vinculada! Agora você pode entrar sem senha.')
    if (error) toast.error(messages[error] || 'Não foi possível vincular o Google. Tente novamente.')
    if (linked || error) {
      url.searchParams.delete('google')
      url.searchParams.delete('googleError')
      window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    }
  }, [])

  async function repeatPurchase(id: string) {
    if (repeating) return
    setRepeating(true)
    try {
      const result = await portalRequest<{ items: CarrinhoItem[]; notices: string[] }>('/api/cliente/compras/repetir?id=' + encodeURIComponent(id))
      if (!result.items.length) { toast.error('Nenhum item desta compra está disponível no momento.'); return }
      setRepeatItems(result.items)
      setTab('loja')
      toast.success('Carrinho preparado com os preços atuais. Revise antes de pagar.')
      if (result.notices.length) toast.info(result.notices.join(' '), { duration: 10000 })
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível repetir a compra.') }
    finally { setRepeating(false) }
  }

  const user = sessao.user
  const cliente = sessao.cliente

  if (!user) return null

  const nome = user.nome || cliente?.nome || 'Cliente'
  const iniciais = nome
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

  const handleLogout = async () => {
    try {
      try{
        if('serviceWorker' in navigator){
          const sub=await (await navigator.serviceWorker.getRegistration())?.pushManager?.getSubscription()
          if(sub){try{await portalRequest('/api/cliente/push',{method:'DELETE',body:JSON.stringify({endpoint:sub.endpoint})})}finally{await sub.unsubscribe()}}
        }
      }catch{}
      await logout()
      try{sessionStorage.removeItem('matilha:carrinho:'+user.id)}catch{}
      toast.success('Sessão encerrada')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Não foi possível sair.') }
  }

  const onCompraFinalizada = () => {
    setConfettiTrigger((t) => t + 1)
    setTimeout(() => setTab('compras'), 1500)
  }

  return (
    <div className="client-portal flex flex-col min-h-dvh bg-background">
      <a className="skip-link" href="#client-content">Pular para o conteúdo</a>
      <Confetti trigger={confettiTrigger} />

      {/* Header */}
      <header className="app-header sticky top-0 z-40 border-b border-border">
        <div className="container max-w-7xl mx-auto px-4 sm:px-6 h-16 sm:h-18 flex items-center justify-between gap-2">
          <Link href="/loja" aria-label="Visitar a vitrine pública"><img src="/images/vitrine/logo-oficial.webp" alt="Matilha Prado" width={43} height={56} className="portal-logo"/></Link>
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <span className="hidden sm:inline text-sm font-medium truncate">
              Olá, <strong className="text-primary">{nome.split(' ')[0]}</strong>
            </span>
            {tab === 'loja' && cartUi && cartUi.itemCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={cartUi.open}
                aria-label={`Abrir carrinho com ${cartUi.itemCount} item(ns)`}
                className="relative size-10 shrink-0 rounded-full border-border bg-background p-0 shadow-sm"
              >
                <ShoppingCart className="size-4" />
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground shadow-sm"
                >
                  {cartUi.itemCount > 99 ? '99+' : cartUi.itemCount}
                </span>
              </Button>
            )}
            {!user.googleVinculado && (
              <Button variant="outline" size="sm" asChild className="h-9 shrink-0" title="Vincular Google a este cadastro">
                <a href="/api/auth/google?intent=vincular" aria-label="Vincular minha conta ao Google">
                  <span className="text-base font-bold text-[#4285F4]" aria-hidden="true">G</span>
                  <span className="hidden sm:inline ml-1">Vincular Google</span>
                </a>
              </Button>
            )}
            <Avatar className="size-9 sm:size-10">
              <AvatarFallback className="bg-primary text-primary-foreground text-sm font-semibold">
                {iniciais || 'CL'}
              </AvatarFallback>
            </Avatar>
            <Button variant="outline" size="sm" onClick={handleLogout} aria-label="Sair da conta" className="h-9 shrink-0">
              <LogOut className="size-4" />
              <span className="hidden sm:inline ml-1">Sair</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <nav aria-label="Navegação do cliente" className="portal-tabs sticky top-16 sm:top-18 z-30 bg-card border-b border-border">
        <div className="container max-w-7xl mx-auto px-2 sm:px-6">
          <div className="portal-tabs-inner flex gap-2 py-2 overflow-x-auto custom-scrollbar">
            {TABS.map((t) => {
              const Icon = t.icon
              const active = tab === t.id
              return (
                <button
                  key={t.id}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'portal-nav-item flex items-center gap-2 px-4 py-3 text-sm font-semibold whitespace-nowrap min-h-11',
                    active
                      ? 'text-primary'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Icon className="size-4" />
                  <span className="hidden md:inline">{t.label}</span>
                  <span className="md:hidden">{{ inicio: 'Início', loja: 'Loja', agendamentos: 'Agenda', pets: 'Pets', vacinas: 'Vacinas', compras: 'Compras', blog: 'Blog' }[t.id]}</span>
                </button>
              )
            })}
          </div>
        </div>
      </nav>

      {/* Conteúdo */}
      <main id="client-content" tabIndex={-1} className="flex-1 w-full min-w-0 max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
        <div className="tab-transition" key={tab}>
          {tab === 'inicio' && <InstallAppCard compact className="mb-6" />}
          {tab === 'inicio' && (
            <ClientHome
              onIrParaLoja={() => setTab('loja')}
              onIrParaAgendamentos={() => setTab('agendamentos')}
              onIrParaPets={() => setTab('pets')}
              onIrParaCompras={() => setTab('compras')}
            />
          )}
          {tab === 'inicio' && <HuskyAssistant onAgenda={()=>setTab('agendamentos')} onAccount={()=>setTab('compras')}/>}
          {tab === 'inicio' && <CustomerClub onShop={() => setTab('loja')} />}
          {tab === 'inicio' && <ClientBlog compact onOpenBlog={() => setTab('blog')} />}
          {tab === 'loja' && (
            <ClientStore
              onCompraFinalizada={onCompraFinalizada}
              initialCart={intent?.destination==='carrinho'} initialProduct={intent?.destination==='loja'?intent.id:undefined}
              repeatItems={repeatItems}
              onRepeatConsumed={() => setRepeatItems(null)}
              onCartUiChange={setCartUi}
            />
          )}
          {tab === 'agendamentos' && <ClientAgendamentos openBooking={intent?.destination === 'agendamentos'} />}
          {tab === 'pets' && <><ClientMeusPets /><ClientCareHub referral={intent?.destination==='indicacao'?intent.id:undefined} initialPlan={intent?.destination==='planos'?intent.id:undefined} onShop={() => setTab('loja')} /></>}
          {tab === 'vacinas' && <ClientVacinas />}
          {tab === 'compras' && <ClientMinhasCompras onRepeat={repeatPurchase} repeating={repeating} />}
          {tab === 'blog' && <ClientBlog onShop={() => setTab('loja')} />}
        </div>
      </main>

      <DraggableWhatsAppHelp />

      {/* Footer */}
      <footer className="border-t border-border bg-muted/30">
        <div className="container max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-center">
          <Logo size="sm" withText />
          <p className="text-xs text-muted-foreground">
            Uma família cuidando da sua.
          </p>
          <Link href="/privacidade" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-md text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">Privacidade e LGPD<span className="sr-only"> (nova aba)</span></Link>
        </div>
      </footer>
    </div>
  )
}
