import {db} from '@/lib/db'
import {amazonFinancialTransactions} from '@/lib/amazon-sp-api'
import {mercadoLivreAccessToken} from '@/lib/mercado-livre'

function cents(amount:unknown,currency:unknown):number|null {
  if(currency!=='BRL'||(typeof amount!=='number'&&typeof amount!=='string')||String(amount).trim()==='')return null
  const value=Number(amount)
  return Number.isFinite(value)&&Number.isSafeInteger(Math.round(value*100))?Math.round(value*100):null
}

type MlDetail={
  charge_info?:{detail_id?:number|string;detail_type?:string;detail_amount?:number|string;detail_sub_type?:string}
  currency_info?:{currency_id?:string}
}
type MlBillingRow={order_id?:number|string;details?:MlDetail[];currency_info?:{currency_id?:string}}
type MlBillingPage={results?:MlBillingRow[];total?:number;offset?:number;limit?:number}

async function mercadoLivreBilling(orderIds:string[]){
  const {token}=await mercadoLivreAccessToken()
  const rows=new Map<string,MlDetail>()
  const found=new Set<string>()
  let invalid=0
  const deadline=Date.now()+100_000
  // Limite oficial de 60 IDs por consulta, chamadas sequenciais e sem consultas por pedido.
  for(let i=0;i<orderIds.length;i+=60){
    if(Date.now()>deadline)throw new Error('Mercado Livre: limite de tempo do relatório.')
    const batch=orderIds.slice(i,i+60)
    const url=new URL('https://api.mercadolibre.com/billing/integration/group/ML/order/details')
    url.searchParams.set('order_ids',batch.join(','))
    const response=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(15000)})
    if(!response.ok)throw new Error('Mercado Livre faturamento: HTTP '+response.status)
    const page=await response.json() as MlBillingPage
    if(!Array.isArray(page.results))throw new Error('Mercado Livre: formato de faturamento não reconhecido.')
    if(typeof page.total==='number'&&page.total>page.results.length)throw new Error('Mercado Livre: relatório de faturamento paginado; consulta incompleta.')
    for(const row of page.results){
      const orderId=String(row.order_id??'')
      if(!batch.includes(orderId)||!Array.isArray(row.details)){invalid++;continue}
      found.add(orderId)
      for(const detail of row.details){
        const id=String(detail.charge_info?.detail_id??'')
        if(!id){invalid++;continue}
        rows.set(id,{...detail,currency_info:detail.currency_info??row.currency_info})
      }
    }
  }
  const byType:Record<string,{count:number;amountCents:number}>=Object.create(null)
  for(const detail of rows.values()){
    const charge=detail.charge_info
    const amount=cents(charge?.detail_amount,detail.currency_info?.currency_id)
    const type=String(charge?.detail_type||'').toUpperCase()
    if(amount===null||!type){invalid++;continue}
    const group=byType[type]??{count:0,amountCents:0}
    group.count++;group.amountCents+=amount;byType[type]=group
  }
  return {ordersRequested:orderIds.length,ordersReported:found.size,invalid,byType,complete:found.size===orderIds.length&&invalid===0}
}

async function amazonBilling(since:Date,until:Date,localOrders:string[]){
  const {transactions,complete}=await amazonFinancialTransactions(since,until)
  const local=new Set(localOrders)
  const found=new Set<string>()
  const byStatus:Record<string,{count:number;amountCents:number}>=Object.create(null)
  const byType:Record<string,{count:number;amountCents:number}>=Object.create(null)
  let invalid=0,withoutLocalOrder=0
  for(const row of transactions){
    const value=cents(row.totalAmount?.currencyAmount,row.totalAmount?.currencyCode)
    if(value===null){invalid++;continue}
    const ids=(row.relatedIdentifiers||[]).filter(r=>r.relatedIdentifierName==='ORDER_ID').map(r=>r.relatedIdentifierValue||'')
    const matches=ids.filter(id=>local.has(id))
    if(!matches.length){withoutLocalOrder++;continue}
    matches.forEach(id=>found.add(id))
    const status=String(row.transactionStatus||'DESCONHECIDO')
    const type=String(row.transactionType||'DESCONHECIDO')
    for(const [collection,key] of [[byStatus,status],[byType,type]] as const){
      const entry=collection[key]??{count:0,amountCents:0}
      entry.count++;entry.amountCents+=value;collection[key]=entry
    }
  }
  return {ordersRequested:local.size,ordersReported:found.size,transactions:transactions.length,invalid,withoutLocalOrder,byStatus,byType,complete:complete&&invalid===0&&found.size===local.size}
}

/** Financeiro separado de Venda, estoque e emissão fiscal. Sem correções automáticas. */
export async function marketplaceFinancialSnapshot(){
  const until=new Date(Date.now()-5*60_000)
  const since=new Date(until.getTime()-30*86400_000)
  const rows=await db.venda.findMany({where:{createdAt:{gte:since,lte:until},marketplaceOrderId:{not:null}},select:{marketplaceOrderId:true,status:true}})
  const ids=(prefix:string)=>[...new Set(rows.flatMap(row=>row.marketplaceOrderId?.startsWith(prefix+':')?[row.marketplaceOrderId.slice(prefix.length+1)]:[]))]
  const [ml,amazon]=await Promise.allSettled([mercadoLivreBilling(ids('mercadolivre')),amazonBilling(since,until,ids('amazon'))])
  return {since:since.toISOString(),until:until.toISOString(),
    mercadoLivre:ml.status==='fulfilled'?{data:ml.value,error:null}:{data:null,error:'Não foi possível consultar a API de faturamento do Mercado Livre. Confira as permissões e tente novamente.'},
    amazon:amazon.status==='fulfilled'?{data:amazon.value,error:null}:{data:null,error:'Não foi possível consultar a Finances API da Amazon. Confira as permissões e tente novamente.'}}
}
