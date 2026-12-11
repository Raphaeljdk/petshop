'use client'
import { BellRing, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import type { AdminAlert, AdminAlertTab } from '@/lib/admin-requests'

export function AdminAlerts({ alerts, error, onOpen, onRefresh }: {
  alerts: AdminAlert[]; error: boolean;
  onOpen: (tab:AdminAlertTab,id?:string|null)=>void; onRefresh:()=>void
}) {
  return <section className="rounded-xl border bg-card p-4 mb-5 space-y-3">
    <div className="flex items-center justify-between gap-2"><h2 className="font-semibold flex items-center gap-2"><BellRing className="size-5 text-primary"/>Solicitações e avisos importantes</h2><Button variant="ghost" size="sm" onClick={onRefresh}>Atualizar</Button></div>
    <p className="text-xs text-muted-foreground">Avisos internos da loja. As solicitações permanecem disponíveis nos módulos correspondentes.</p>
    {error&&<p role="alert" className="text-sm text-destructive">Não foi possível atualizar os avisos. Tente novamente.</p>}
    {!error&&!alerts.length&&<p role="status" className="text-sm text-muted-foreground">Carregando avisos...</p>}
    {alerts.map(alert=><Button key={alert.tab} variant="outline" className="w-full justify-between h-auto min-h-11 whitespace-normal gap-2 text-left" onClick={()=>onOpen(alert.tab,alert.newestId)}><span className="flex-1">{alert.title}</span><Badge variant={alert.count?'default':'secondary'}>{alert.count}</Badge><ChevronRight className="size-4 shrink-0"/></Button>)}
  </section>
}
