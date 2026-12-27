'use client'

import {SiteAnalyticsView} from './SiteAnalyticsView'
import {PedidosView} from './PedidosView'
import {OperacaoView} from './OperacaoView'
import {HuskyAssistant} from '@/components/husky/HuskyAssistant'
import { useCallback, useEffect, useState } from 'react'
import { LogOut, Radio, ChevronRight, Menu, Search, Command as CommandIcon } from 'lucide-react'
import { Sidebar, type TabId } from '@/components/layout/Sidebar'
import { DashboardView } from '@/components/dashboard/DashboardView'
import { KanbanBoard } from '@/components/kanban/KanbanBoard'
import { AnamneseView } from '@/components/admin/AnamneseView'
import { AndreOperations } from '@/components/operacional/AndreOperations'
import { isOperationalOperator } from '@/lib/operational-access'
import { AgendamentosView } from '@/components/agendamentos/AgendamentosView'
import { EcommerceView } from '@/components/ecommerce/EcommerceView'
import { IntegracoesView } from '@/components/integracoes/IntegracoesView'
import { useTabHistory } from '@/hooks/use-tab-history'
import { NotificacoesView } from '@/components/notificacoes/NotificacoesView'
import { ClientesView } from '@/components/clientes/ClientesView'
import { EntregasView } from '@/components/admin/EntregasView'
import { PagamentosView } from '@/components/admin/PagamentosView'
import { ContabilidadeView } from './ContabilidadeView'
import { ComandasView } from './ComandasView'
import { FiscalView } from '@/components/admin/FiscalView'
import { CuponsView } from '@/components/admin/CuponsView'
import { AdminInvitations } from '@/components/admin/AdminInvitations'
import { NotificationBell } from '@/components/admin/NotificationBell'
import { AdminCommandMenu, type AdminCommandAction } from '@/components/admin/AdminCommandMenu'
import { Button } from '@/components/ui/button'
import { Logo } from '@/components/brand/Logo'
import { useAuth } from '@/components/providers/AuthProvider'
import { useRealtime } from '@/hooks/use-realtime'
import { toast } from 'sonner'
import type { Notificacao } from '@/lib/types'
import { InstallAppCard } from '@/components/pwa/InstallAppCard'
import { EditorialManager } from './EditorialManager'
import { ManagementConsole } from './ManagementConsole'
import { ClubManagement } from './ClubManagement'
import { CustomerExperienceAdmin } from './CustomerExperienceAdmin'
import { PortalEditorialAdmin } from './PortalEditorialAdmin'
import { GravatasView } from './GravatasView'
import { AdminAlerts } from './AdminAlerts'
import { useAdminAlerts } from '@/hooks/use-admin-alerts'
import type { AdminAlertTab } from '@/lib/admin-requests'
import { SalesInsights } from '@/components/dashboard/SalesInsights'

function AdminPanelImpl() {
  const { sessao, logout } = useAuth()
  const { tab, setTab } = useTabHistory<TabId>('dashboard')
  const [counts, setCounts] = useState<{
    novo?: number
    andamento?: number
    notificacoesNaoLidas?: number
  }>({})
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [ecommerceRefreshSignal, setEcommerceRefreshSignal] = useState(0)
  const [entregasRefreshSignal, setEntregasRefreshSignal] = useState(0)
  const [pagamentosRefreshSignal, setPagamentosRefreshSignal] = useState(0)
  const [commandOpen, setCommandOpen] = useState(false)
  const atualizarContagemKanban = useCallback((c: { novo: number; andamento: number }) => {
    setCounts((prev) => prev.novo === c.novo && prev.andamento === c.andamento
      ? prev : { ...prev, novo: c.novo, andamento: c.andamento })
  }, [])

  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get('ml')
    if (result === 'connected' || result === 'error') setTab('integracoes')
  }, [setTab])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const pageNames: Record<TabId, string> = {
    'analytics-site': 'Analytics do Site',
    pedidos: 'Pedidos e Solicitações',
    operacao: 'Operação e disponibilidade',
    dashboard: 'Visão geral',
    kanban: 'Kanban de pets',
    anamnese: 'Ficha de Anamnese',
    agendamentos: 'Agendamentos',
    ecommerce: 'Estoque',
    integracoes: 'Integrações',
    notificacoes: 'Notificações',
    clientes: 'Cadastro de clientes',
    entregas: 'Entregas',
    pagamentos: 'Pagamentos',
    fiscal: 'Fiscal e Notas',
    comandas: 'Comandas e caixa',
    contabilidade: 'Contabilidade',
    cupons: 'Cupons e influenciadores',
    gravatas: 'Gravatas personalizadas',
    solicitacoes: 'Solicitações de clientes',
    'servicos-portal': 'Planos e vales-presente',
    clube: 'Clube Matilha',
    vitrine: 'Vitrine e campanhas',
    gestao: 'Gestão da loja',
    indicadores: 'Indicadores de vendas',
    relacionamento: 'Relacionamento',
    equipe: 'Equipe e convites',
    blog: 'Gerenciamento do Blog',
  }
  const user = sessao.user
  const [gravataId,setGravataId] = useState<string|null>(null)
  const openAlert = (next:AdminAlertTab,id?:string|null) => {
    if(next==='gravatas')setGravataId(id??null)
    setTab(next)
  }
  const {alerts,error:alertsError,refresh:refreshAlerts} = useAdminAlerts(user?.role==='ADMIN',openAlert)
  const alertCount = (next: AdminAlertTab) => alerts.find(a=>a.tab===next)?.count || 0
  const alertTotal = alerts.reduce((sum,a)=>sum+a.count,0)
  const sidebarCounts = {...counts, notificacoesNaoLidas:(counts.notificacoesNaoLidas||0)+alertTotal,
    gravatas:alertCount('gravatas'), solicitacoes:alertCount('solicitacoes'), blog:alertCount('blog'), servicosPortal:alertCount('servicos-portal')}


  const handleRealtime = useCallback((event: string, data: any) => {
    if (event === 'processo:novo') {
      toast.info(`Novo processo: ${data?.petNome || 'pet'} — ${data?.servico || ''}`)
      setCounts((prev) => ({ ...prev, novo: (prev.novo || 0) + 1 }))
    } else if (event === 'processo:finalizado') {
      toast.success('Processo finalizado e notificações enviadas')
    } else if (event === 'venda:nova') {
      toast.success(`Nova venda: R$ ${(data?.total ?? 0).toFixed(2)}`)
      setEcommerceRefreshSignal((n) => n + 1)
      setEntregasRefreshSignal((n) => n + 1)
      setPagamentosRefreshSignal((n) => n + 1)
    } else if (event === 'pagamento:aprovado') {
      toast.success(`Pagamento aprovado: ${data?.vendaId?.slice(-8).toUpperCase() || ''}`)
      setPagamentosRefreshSignal((n) => n + 1)
      setEcommerceRefreshSignal((n) => n + 1)
    } else if (event === 'pagamento:rejeitado') {
      toast.error(`Pagamento rejeitado: ${data?.vendaId?.slice(-8).toUpperCase() || ''}`)
      setPagamentosRefreshSignal((n) => n + 1)
    } else if (event === 'notificacao:nova') {
      setCounts((prev) => ({
        ...prev,
        notificacoesNaoLidas: (prev.notificacoesNaoLidas || 0) + 1,
      }))
    }
  }, [])

  const { isConnected } = useRealtime([
    { event: 'processo:novo', handler: (d) => handleRealtime('processo:novo', d) },
    { event: 'processo:finalizado', handler: (d) => handleRealtime('processo:finalizado', d) },
    { event: 'venda:nova', handler: (d) => handleRealtime('venda:nova', d) },
    { event: 'pagamento:aprovado', handler: (d) => handleRealtime('pagamento:aprovado', d) },
    { event: 'pagamento:rejeitado', handler: (d) => handleRealtime('pagamento:rejeitado', d) },
    { event: 'notificacao:nova', handler: (d) => handleRealtime('notificacao:nova', d) },
  ])

  const handleNovoAgendamento = useCallback(() => {
    setTab('agendamentos')
    setTimeout(() => window.dispatchEvent(new CustomEvent('agendamentos:novo')), 80)
  }, [setTab])

  const handleNovoProduto = useCallback(() => {
    setTab('ecommerce')
    setTimeout(() => window.dispatchEvent(new CustomEvent('ecommerce:novo-produto')), 80)
  }, [setTab])

  const handleNovaVenda = useCallback(() => {
    setTab('ecommerce')
    setTimeout(() => window.dispatchEvent(new CustomEvent('ecommerce:nova-venda')), 80)
  }, [setTab])

  useEffect(() => {
    const carregar = async () => {
      try {
        const res = await fetch('/api/notificacoes', { credentials: 'same-origin' })
        if (res.ok) {
          const data: Notificacao[] = await res.json()
          const pendentes = data.filter((n) => n.status === 'pendente').length
          setCounts((prev) => ({ ...prev, notificacoesNaoLidas: pendentes }))
        }
      } catch {}
    }
    void carregar()
  }, [tab])

  const handleLogout = async () => {
    try {
      await logout()
      toast.success('Sessão encerrada')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível sair.')
    }
  }

  if (!user) return null

  if (user.role === 'CONTADOR') return <div className="min-h-dvh bg-background"><header className="flex items-center justify-between gap-3 border-b p-4"><Logo size="sm"/><Button variant="outline" onClick={handleLogout}>Sair</Button></header><main className="mx-auto max-w-6xl p-4 sm:p-8"><ContabilidadeView/></main></div>
  if (user.role === 'KANBAN') {
    const acessoOperacional = isOperationalOperator(user)
    return (
      <div className="app-shell flex min-h-dvh flex-col bg-background">
        <header className="app-header sticky top-0 z-40 border-b border-border">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <Logo size="sm" withText={false} />
              <div>
                <p className="text-sm font-semibold">Agenda Matilha Prado</p>
                <p className="text-xs text-muted-foreground">{acessoOperacional ? 'Banhos, agenda e entregas' : 'Acesso exclusivo ao Kanban'}</p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="size-4" />
              <span className="ml-1">Sair</span>
            </Button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {acessoOperacional ? <AndreOperations /> : <KanbanBoard limitedAccess />}
        </main>
      </div>
    )
  }

  return (
    <div className="app-shell flex flex-col bg-background">
      <a className="skip-link" href="#admin-content">Pular para o conteúdo</a>
      <header className="app-header sticky top-0 z-40 border-b border-border">
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 lg:px-6 h-16 lg:h-18">
          <div className="flex items-center gap-2 min-w-0">
            <Button variant="ghost" size="icon" className="lg:hidden shrink-0 size-10" onClick={() => setSidebarOpen(true)} id="admin-menu-trigger" aria-expanded={sidebarOpen} aria-label="Abrir menu">
              <Menu className="size-5" />
            </Button>
            <div className="lg:hidden min-w-0"><Logo size="sm" withText={false} /></div>
            <div className="hidden lg:flex items-center gap-3 text-sm">
              <span className="text-muted-foreground">Administração</span>
              <ChevronRight className="size-3.5 text-muted-foreground/60" />
              <span className="font-semibold">{pageNames[tab]}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="hidden sm:flex items-center gap-1.5 text-xs">
              <Radio className={`size-3.5 ${isConnected ? 'text-green-500 animate-pulse' : 'text-muted-foreground'}`} />
              <span className={isConnected ? 'text-green-600 font-medium' : 'text-muted-foreground'}>
                {isConnected ? 'Conectado' : 'Reconectando'}
              </span>
            </div>
            <div className="hidden md:flex items-center gap-2.5 border-l border-border pl-3">
              <div className="size-9 rounded-full bg-secondary text-white flex items-center justify-center text-xs font-bold" aria-hidden="true">{user.nome.slice(0, 2).toUpperCase()}</div>
              <div><p className="text-sm font-semibold max-w-40 truncate">{user.nome}</p><p className="text-xs text-muted-foreground">Administrador</p></div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCommandOpen(true)}
              className="admin-command-trigger h-9 gap-2"
              aria-label="Abrir busca rápida"
            >
              <Search className="size-4 sm:hidden" />
              <CommandIcon className="hidden size-4 sm:block" />
              <span className="hidden lg:inline">Buscar ou navegar</span>
              <kbd className="hidden xl:inline-flex rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                Ctrl K
              </kbd>
            </Button>
            <NotificationBell onVerTodas={() => setTab('notificacoes')} alerts={alerts} onOpenAlert={openAlert} />
            <Button variant="outline" size="sm" onClick={handleLogout} aria-label="Sair da conta" className="h-9 sm:h-9">
              <LogOut className="size-4" /><span className="hidden sm:inline ml-1">Sair</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar active={tab} onChange={next=>{setGravataId(null);setTab(next)}} counts={sidebarCounts} mobileOpen={sidebarOpen} onMobileClose={() => setSidebarOpen(false)} />
        <main id="admin-content" tabIndex={-1} className="app-main flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 custom-scrollbar">
          <div className="tab-transition" key={tab}>
            {tab === 'dashboard' && <InstallAppCard compact className="mb-6" />}
            {tab === 'dashboard' && (
              <DashboardView
                onIrParaKanban={() => setTab('kanban')}
                onIrParaAgendamentos={() => setTab('agendamentos')}
                onNovoAgendamento={handleNovoAgendamento}
                onNovoProduto={handleNovoProduto}
                onIrParaEcommerce={() => setTab('ecommerce')}
                onNovaVenda={handleNovaVenda}
                onIrParaNotificacoes={() => setTab('notificacoes')}
                onIrParaClientes={() => setTab('clientes')}
                onIrParaIntegracoes={() => setTab('integracoes')}
                onIrParaEntregas={() => setTab('entregas')}
                onIrParaPagamentos={() => setTab('pagamentos')}
                onIrParaFiscal={() => setTab('fiscal')}
              />
            )}
            {tab === 'kanban' && <KanbanBoard onCountsChange={atualizarContagemKanban} />}
            {tab === 'anamnese' && <AnamneseView />}
            {tab === 'agendamentos' && <AgendamentosView />}
            {tab === 'ecommerce' && <EcommerceView refreshSignal={ecommerceRefreshSignal} />}
            {tab === 'integracoes' && <IntegracoesView />}
            {tab === 'notificacoes' && <><AdminAlerts alerts={alerts} error={alertsError} onOpen={openAlert} onRefresh={refreshAlerts}/><NotificacoesView /></>}
            {tab === 'clientes' && <ClientesView />}
            {tab === 'equipe' && <AdminInvitations />}
            {tab === 'entregas' && <EntregasView refreshSignal={entregasRefreshSignal} />}
            {tab === 'pagamentos' && <PagamentosView refreshSignal={pagamentosRefreshSignal} />}
            {tab === 'fiscal' && <FiscalView />}
            {tab === 'analytics-site' && <SiteAnalyticsView />}
            {tab === 'pedidos' && <PedidosView />}
            {tab === 'operacao' && <OperacaoView />}
            {tab === 'comandas' && <ComandasView />}
            {tab === 'contabilidade' && <ContabilidadeView />}
            {tab === 'cupons' && <CuponsView />}
            {tab === 'dashboard' && <><AdminAlerts alerts={alerts} error={alertsError} onOpen={openAlert} onRefresh={refreshAlerts}/><HuskyAssistant onAccount={()=>setTab('dashboard')} onAgenda={()=>setTab('agendamentos')}/></>}
            {tab === 'relacionamento' && <CustomerExperienceAdmin />}
            {tab === 'gravatas' && <GravatasView initialId={gravataId} onUpdated={refreshAlerts}/>}
            {tab === 'solicitacoes' && <CustomerExperienceAdmin section="solicitacoes"/>}
            {tab === 'clube' && <ClubManagement />}
            {tab === 'gestao' && <ManagementConsole />}
            {tab === 'indicadores' && <SalesInsights />}
            {tab === 'servicos-portal' && <PortalEditorialAdmin section="services" />}
            {tab === 'vitrine' && <EditorialManager />}
            {tab === 'blog' && <PortalEditorialAdmin section="blog" />}
          </div>
        </main>
      </div>

      <AdminCommandMenu
        open={commandOpen}
        onOpenChange={setCommandOpen}
        onNavigate={(nextTab) => {setGravataId(null);setTab(nextTab)}}
        onAction={(action: AdminCommandAction) => {
          if (action === 'novo-produto') handleNovoProduto()
          if (action === 'novo-agendamento') handleNovoAgendamento()
          if (action === 'nova-venda') handleNovaVenda()
        }}
      />

      <footer className="hidden sm:block bg-card border-t border-border px-6 py-2">
        <p className="text-xs text-muted-foreground text-center">Matilha Prado · Painel administrativo</p>
      </footer>
    </div>
  )
}

export default function AdminPanel() {
  return <AdminPanelImpl />
}
