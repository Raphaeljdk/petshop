import {pagamentoRealAprovado,type VendaComandaPagamento} from './comanda-pagamento-policy'
export type FinanceiroInput={status:string;fechadaEm:Date|null;principalCentavos:number;extras:Array<{status:string;precoCentavos:number}>;produtos:Array<VendaComandaPagamento>;cobrancas:Array<VendaComandaPagamento|null|undefined>}
export function resumoComanda(input:FinanceiroInput){
 const totalCentavos=input.principalCentavos+input.extras.filter(x=>['autorizado','realizado'].includes(x.status)).reduce((n,x)=>n+x.precoCentavos,0)+input.produtos.filter(x=>x.status!=='cancelada').reduce((n,x)=>n+Math.round(x.total*100),0)
 const unique=new Map(input.cobrancas.filter((v):v is VendaComandaPagamento=>!!v&&!!v.id).map(v=>[v.id!,v]))
 const vendas=[...unique.values()]
 const pagoCentavos=vendas.filter(v=>pagamentoRealAprovado(v,Math.round(v.total*100))).reduce((n,v)=>n+Math.round(v.total*100),0)
 const estorno=vendas.some(v=>v.mercadoPagoStatus==='refunded')
 const parcial=vendas.some(v=>v.mercadoPagoStatus==='partially_refunded')
 const pendente=vendas.some(v=>v.status==='pendente')
 const falhou=vendas.some(v=>['rejected','failed'].includes(v.mercadoPagoStatus??''))
 const operacional=input.status==='cancelado'?'Cancelada':input.fechadaEm?'Fechada':input.status==='finalizado'?'Finalizada':input.status==='aguardando_resposta'?'Aguardando finalização':input.status==='em_andamento'?'Em atendimento':'Aberta'
 const financeiro=parcial?'Parcialmente estornada':estorno?'Estorno confirmado — conferir valores':pagoCentavos>=totalCentavos?'Paga integralmente':pagoCentavos>0?'Parcialmente paga':falhou?'Falha no pagamento':pendente?'Aguardando pagamento':'Não paga'
 return {operacional,financeiro,totalCentavos,pagoCentavos,saldoCentavos:estorno||parcial?null:Math.max(0,totalCentavos-pagoCentavos),taxasCentavos:null,estornadoCentavos:null,conciliacaoNecessaria:estorno||parcial||pagoCentavos>totalCentavos}
}
