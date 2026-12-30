import { db } from '@/lib/db'
import { ensureFiscalDraftForSale } from '@/lib/fiscal-drafts'
import { pickMarketplaceProduct } from '@/lib/marketplace-product-match'
import { syncStockAfterHubWrite } from '@/lib/stock-sync-after-write'
import { debitForSale } from '@/lib/sale-stock-policy'

export type MarketplaceChannel = 'mercadolivre' | 'amazon'
export type MarketplaceSaleItem = {
  externalProductId?: string | null
  sku?: string | null
  title?: string | null
  quantity: number
  unitPrice: number
}
export type MarketplaceSaleInput = {
  channel: MarketplaceChannel
  orderId: string
  createdAt: Date
  total: number
  buyerName?: string | null
  buyerDocument?: string | null
  items: MarketplaceSaleItem[]
  // Retroativo: não presumir que a venda ainda não foi abatida do saldo físico.
  historical?: boolean
}

async function resolveProduct(channel: MarketplaceChannel, item: MarketplaceSaleItem) {
  const where = [
    ...(channel === 'mercadolivre' && item.externalProductId ? [{ mlItemId: item.externalProductId }] : []),
    ...(channel === 'amazon' && item.externalProductId ? [{ amazonAsin: item.externalProductId }] : []),
    ...(item.sku ? [{ sku: item.sku }] : []),
  ]
  if (!where.length) return null
  const candidates = await db.produto.findMany({ where: { OR: where }, take: 10 })
  return pickMarketplaceProduct(candidates,channel,item)
}

export async function registerMarketplaceSale(input: MarketplaceSaleInput) {
  const marketplaceOrderId = input.channel + ':' + input.orderId
  const existing = await db.venda.findUnique({ where: { marketplaceOrderId }, select: { id: true } })
  if (existing) {
    // Pedido já registrado (inclusive legado). Nunca debitar duas vezes.
    return { created: false, vendaId: existing.id, imported: true, status: 'registered', error: null }
  }
  if (!input.items.length) throw new Error('Pedido sem itens: ' + input.orderId)
  if(!Number.isFinite(input.createdAt.getTime()))throw new Error('Data de compra inválida.')
  const stockReview:string[]=[]
  let incompleteItems=false

  const resolved: Array<{ productId: string; nome: string; quantidade: number; unitPrice: number }> = []
  for (const item of input.items) {
    const product = await resolveProduct(input.channel, item)
    // Segregar reconhecimento financeiro da baixa física. Um SKU espelhado
    // pode ter vínculo de anúncio inequívoco mas não um estoque unificado.
    if(item.sku){
      const mirrors=await db.produto.count({where:{sku:item.sku}})
      if(mirrors>1)stockReview.push('SKU '+item.sku+' em '+mirrors+' cadastros; conferir estoque físico.')
    }
    if(!product){
      incompleteItems=true
      stockReview.push('Item sem vínculo único: '+(item.sku||item.externalProductId||item.title||'sem identificação'))
      continue
    }
    resolved.push({
      productId: product.id,
      nome: product.nome,
      quantidade: Math.max(1, Math.floor(item.quantity)),
      unitPrice: Math.max(0, Number(item.unitPrice || 0)),
    })
  }
  const subtotal = input.items.reduce((value,item)=>value+Math.max(0,Number(item.unitPrice||0))*Math.max(1,Math.floor(item.quantity)),0)
  const total = Number.isFinite(input.total) && input.total > 0 ? input.total : subtotal
  if(!Number.isFinite(total)||total<=0)throw new Error('Valor confirmado indisponível.')
  if(incompleteItems&&!(Number.isFinite(input.total)&&input.total>0))throw new Error('Vínculo incompleto sem total confirmado pelo canal.')
  const needsReview=input.historical||stockReview.length>0
  // Não persistir itens parciais: impedir que uma NF-e seja preparada com mercadorias incompletas.
  const saleItems=incompleteItems?[]:resolved
  const quantidades = new Map<string, number>()
  for (const item of resolved) quantidades.set(item.productId, (quantidades.get(item.productId) || 0) + item.quantidade)

  const resultado = await db.$transaction(async (tx) => {
    const venda = await tx.venda.create({
      data: {
        clienteId: null,
        total,
        subtotalProdutos: subtotal,
        descontoCupom: 0,
        canal: input.channel,
        status: 'concluida',
        marketplaceOrderId,
        marketplaceBuyerDocument: input.buyerDocument?.replace(/\D/g, '') || null,
        marketplaceBuyerName: input.buyerName?.trim() || null,
        observacoes: 'Venda de e-commerce ' + (input.channel === 'mercadolivre' ? 'Mercado Livre' : 'Amazon') + ' #' + input.orderId +
          (needsReview?' | PENDÊNCIA DE CONCILIAÇÃO: nenhuma baixa automática nem rascunho fiscal. '+stockReview.join('; '):'')+
          (incompleteItems?' | Itens originais: '+JSON.stringify(input.items.map(i=>({id:i.externalProductId,sku:i.sku,title:i.title,qty:i.quantity,unit:i.unitPrice}))):''),
        tipoEntrega: 'marketplace',
        statusEntrega: 'pendente',
        createdAt: input.createdAt,
        itens: { create: saleItems.map((item) => ({
          produtoId: item.productId, quantidade: item.quantidade, precoUnit: item.unitPrice,
        })) },
      },
    })

    const alertas: string[] = []
    if (needsReview) return {id:venda.id,alertas}
    for (const [id, quantidade] of quantidades) {
      const produto = await tx.produto.findUniqueOrThrow({ where: { id }, select: { nome: true, estoque: true } })
      const diferenca = Math.max(0, quantidade - Math.max(0, produto.estoque))
      // Mesmo um pedido com ruptura precisa ser registrado, pois a venda já aconteceu.
      // O saldo não pode ficar negativo; a divergência é sinalizada ao operador.
      const update = await tx.produto.updateMany({
        where: { id, estoque: { gte: quantidade } },
        data: { estoque: debitForSale(quantidade) },
      })
      if (!update.count) {
        await tx.produto.update({ where: { id }, data: { estoque: 0, estoqueHub: 0 } })
        alertas.push('Revisar saldo de ' + produto.nome + ': faltam ' + diferenca + ' unidade(s).')
      } else {
        const atualizado = await tx.produto.findUniqueOrThrow({ where: { id }, select: { estoque: true } })
        await tx.produto.update({ where: { id }, data: { estoqueHub: atualizado.estoque } })
      }
    }
    await tx.venda.update({ where: { id: venda.id }, data: { marketplaceStockAppliedAt: new Date() } })
    return { id: venda.id, alertas }
  })
  if (needsReview) return {created:true,vendaId:resultado.id,imported:true,status:'stock_review',error:null}
  // Uma venda confirmada de marketplace também recebe um único rascunho fiscal.
  // Antes de transmitir a NF-e, conciliar notas que possam ter sido emitidas no canal.
  try { await ensureFiscalDraftForSale(resultado.id) }
  catch (error) { console.error('[marketplace-sales] rascunho fiscal pendente:', error) }
  const sync = await syncStockAfterHubWrite([...quantidades.keys()])
  if (sync.status === 'attention') resultado.alertas.push('Venda registrada; conferir sincronização dos produtos vendidos nos canais.')
  return {
    created: true,
    vendaId: resultado.id,
    imported: true,
    status: resultado.alertas.length ? 'stock_review' : 'registered',
    error: resultado.alertas.join(' ') || null,
  }
}
