'use client'

import type { ComponentType } from 'react'
import {
  Activity,
  CalendarClock,
  CreditCard,
  FileText,
  LayoutDashboard,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Truck,
  UsersRound,
  Plug,
  Bell,
  TicketPercent,
  ShieldCheck,
  Stethoscope,
  Gift, MessageSquare, HeartHandshake, Megaphone, ChartNoAxesCombined,
} from 'lucide-react'
import type { TabId } from '@/components/layout/Sidebar'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'

export type AdminCommandAction = 'novo-produto' | 'novo-agendamento' | 'nova-venda'

type AdminCommandMenuProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onNavigate: (tab: TabId) => void
  onAction: (action: AdminCommandAction) => void
}

const navigation: Array<{
  id: TabId
  label: string
  icon: ComponentType<{ className?: string }>
  keywords: string
}> = [
  { id: 'dashboard', label: 'Visão geral', icon: LayoutDashboard, keywords: 'dashboard início indicadores' },
  { id: 'kanban', label: 'Kanban de pets', icon: Activity, keywords: 'atendimentos processos pets' },
  { id: 'anamnese', label: 'Ficha de Anamnese', icon: Stethoscope, keywords: 'fichas check-in check-out aceite tutores' },
  { id: 'agendamentos', label: 'Agendamentos', icon: CalendarClock, keywords: 'agenda horários serviços' },
  { id: 'clientes', label: 'Cadastro de clientes', icon: UsersRound, keywords: 'clientes tutores animais' },
  { id: 'ecommerce', label: 'Produtos e estoque', icon: Package, keywords: 'loja produtos estoque catálogo' },
  { id: 'entregas', label: 'Entregas', icon: Truck, keywords: 'frete pedidos envios' },
  { id: 'pagamentos', label: 'Pagamentos', icon: CreditCard, keywords: 'mercado pago pix cartão vendas' },
  { id: 'comandas', label: 'Comandas', icon: ShoppingCart, keywords: 'recebimento presencial pos atendimento' },
  { id: 'contabilidade', label: 'Contabilidade', icon: FileText, keywords: 'contador relatorio xml' },
  { id: 'fiscal', label: 'Fiscal e Notas', icon: FileText, keywords: 'nota fiscal nfe nf-e xml danfe sefaz imposto' },
  { id: 'integracoes', label: 'Integrações', icon: Plug, keywords: 'marketplace mercado livre amazon api' },
  { id: 'notificacoes', label: 'Notificações', icon: Bell, keywords: 'avisos alertas mensagens' },
  { id: 'cupons', label: 'Cupons e influenciadores', icon: TicketPercent, keywords: 'descontos influenciadores promocoes' },
  { id: 'relacionamento', label: 'Relacionamento e fidelidade', icon: UsersRound, keywords: 'favoritos lembretes avaliacao agendamento clube pontos resgate' },
  { id: 'gravatas', label: 'Gravatas personalizadas', icon: Gift, keywords: 'foto nome ideia personalização gravata' },
  { id: 'solicitacoes', label: 'Solicitações de clientes', icon: MessageSquare, keywords: 'mensagens agendamento responder' },
  { id: 'servicos-portal', label: 'Planos e vales-presente', icon: Gift, keywords: 'pacotes banho cronograma presente' },
  { id: 'clube', label: 'Clube Matilha', icon: HeartHandshake, keywords: 'fidelidade pontos clube' },
  { id: 'vitrine', label: 'Vitrine e campanhas', icon: Megaphone, keywords: 'marketing campanhas banners editorial' },
  { id: 'gestao', label: 'Gestão da loja', icon: LayoutDashboard, keywords: 'gestão administração financeiro operação' },
  { id: 'indicadores', label: 'Indicadores de vendas', icon: ChartNoAxesCombined, keywords: 'analytics vendas métricas indicadores' },
  { id: 'blog', label: 'Gerenciamento do Blog', icon: FileText, keywords: 'artigos histórias aprovação publicar diário' },
  { id: 'equipe', label: 'Equipe e convites', icon: ShieldCheck, keywords: 'usuarios administradores acesso' },
]

export function AdminCommandMenu({
  open,
  onOpenChange,
  onNavigate,
  onAction,
}: AdminCommandMenuProps) {
  const navigate = (tab: TabId) => {
    onOpenChange(false)
    onNavigate(tab)
  }

  const action = (value: AdminCommandAction) => {
    onOpenChange(false)
    onAction(value)
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Busca rápida do painel"
      description="Navegue entre áreas e execute ações administrativas."
      className="sm:max-w-xl"
    >
      <CommandInput placeholder="Buscar página ou ação..." />
      <CommandList>
        <CommandEmpty>
          <div className="flex flex-col items-center gap-2 py-4 text-muted-foreground">
            <Search className="size-5" />
            Nenhum resultado encontrado.
          </div>
        </CommandEmpty>

        <CommandGroup heading="Navegação">
          {navigation.map((item) => {
            const Icon = item.icon
            return (
              <CommandItem
                key={item.id}
                value={`${item.label} ${item.keywords}`}
                onSelect={() => navigate(item.id)}
              >
                <Icon className="size-4" />
                <span>{item.label}</span>
              </CommandItem>
            )
          })}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Ações rápidas">
          <CommandItem value="novo produto cadastrar produto" onSelect={() => action('novo-produto')}>
            <Plus className="size-4" />
            Novo produto
          </CommandItem>
          <CommandItem value="novo agendamento criar agenda" onSelect={() => action('novo-agendamento')}>
            <CalendarClock className="size-4" />
            Novo agendamento
          </CommandItem>
          <CommandItem value="nova venda registrar venda" onSelect={() => action('nova-venda')}>
            <ShoppingCart className="size-4" />
            Registrar venda
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}
