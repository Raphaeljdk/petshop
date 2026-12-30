/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS tests use Node's require to load fixtures and mocks. */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const ts=require('typescript')
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const sync=read('src/lib/marketplace-sync.ts')
const helpers=sync.slice(sync.indexOf('const DAY_MS'),sync.indexOf('async function mlJson'))
const context=vm.createContext({Date,db:{venda:{findMany:async()=>[
 {marketplaceOrderId:'amazon:a',total:20,status:'concluida',marketplaceStockAppliedAt:null},
 {marketplaceOrderId:'amazon:b',total:9,status:'cancelada',marketplaceStockAppliedAt:null},
]}}})
vm.runInContext(ts.transpileModule(helpers,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText+';globalThis.helpers={lookback,historical,reconcile}',context)
test('backfill of 30 days independent of recent checkpoint',()=>{
 const now=Date.now()
 const date=context.helpers.lookback(new Date(now-3600000),true)
 assert.ok(Math.abs(now-date.getTime()-30*86400000)<1000)
 assert.ok(now-context.helpers.lookback(new Date(now-3600000)).getTime()<8*3600000)
})
test('historical order threshold preserves stock after 48h',()=>{
 const now=new Date()
 assert.equal(context.helpers.historical(new Date(+now-2*86400000),now),true)
 assert.equal(context.helpers.historical(new Date(+now-86400000),now),false)
})
test('reconciliation deduplicates IDs and identifies missing and divergent orders',async()=>{
 const result=await context.helpers.reconcile('amazon',[{id:'a',total:21},{id:'a',total:21},{id:'b',total:9},{id:'c',total:4}])
 assert.equal(result.externalOrders,3);assert.equal(result.registeredOrders,1)
 assert.equal(result.missingOrders,2);assert.equal(result.externalTotal,34)
 assert.equal(result.registeredTotal,20);assert.equal(result.valueDifferences,1)
 assert.equal(result.historicalStockReview,1)
})
test('gift cancellation guards all payment evidence and age',()=>{
 const cron=read('src/app/api/cron/cancelar-pendentes/route.ts')
 assert.match(cron,/48\*60\*60\*1000/)
 assert.match(cron,/paidAt:null,paymentReference:null,voucherCode:null,balanceCents:0/)
 assert.match(cron,/createdAt:\{lte:giftCutoff\}/)
 const api=read('src/app/api/admin/portal/route.ts')
 assert.match(api,/where:\{ id:voucher.id, \.\.\.pendingGift \}/)
 assert.match(api,/if \(!changed.count\)/)
})
test('no 100-order sync cap and historical stock and fiscal writes bypassed',()=>{
 assert.doesNotMatch(sync,/orders\.slice\(0, 100\)|orders\.length < 100|amazonOrdersUpdatedSince\(since, 100\)/)
 const register=read('src/lib/marketplace-sales.ts')
 assert.ok(register.indexOf('if (needsReview) return {id:venda.id,alertas}')<register.indexOf('for (const [id, quantidade] of quantidades)'))
 assert.ok(register.indexOf("if (needsReview) return {created:true")<register.indexOf('try { await ensureFiscalDraftForSale'))
})

test('ambiguous SKU records confirmed revenue without inventing a product or triggering fiscal emission',()=>{
 const register=read('src/lib/marketplace-sales.ts')
 assert.match(register,/mirrors>1\)stockReview\.push/)
 assert.match(register,/const saleItems=incompleteItems\?\[\]:resolved/)
 assert.match(register,/itens: \{ create: saleItems\.map/)
 assert.match(register,/PENDÊNCIA DE CONCILIAÇÃO/)
})


test('automatic inventory cannot send unverified stock or overwrite an Amazon FBA listing',()=>{
 const stock=read('src/lib/inventory-sync.ts')
 const amazon=read('src/lib/amazon-sp-api.ts')
 const auto=read('src/lib/marketplace-auto-sync.ts')
 assert.match(stock,/marketplaceStockConfirmation\.findMany/)
 assert.match(stock,/confirmed\.mlItemId===p\.mlItemId/)
 assert.match(stock,/p\.estoque===confirmed\.confirmedStock/)
 assert.match(stock,/duplicatedSkus\.has\(sku\)/)
 assert.ok(stock.indexOf('amazonSellerStockSnapshot(product.sku,product.amazonAsin)')<stock.indexOf('await amazonUpdateListingQuantity'))
 assert.match(amazon,/fulfillmentChannelCode!=='DEFAULT'/)
 assert.match(stock,/if\(actual!==quantity\)/)
 assert.match(auto,/!sales\.mercadoLivreError && !sales\.amazonError/)
})

test('financial coverage uses cents and reports only transactions tied to ERP orders',async()=>{
 const src=read('src/lib/marketplace-financial.ts')
 const body=src.slice(src.indexOf('function cents'),src.indexOf('/** Financeiro separado'))
 const mock=vm.createContext({Date,amazonFinancialTransactions:async()=>({complete:true,transactions:[
   {transactionStatus:'RELEASED',transactionType:'Shipment',totalAmount:{currencyCode:'BRL',currencyAmount:'19.90'},relatedIdentifiers:[{relatedIdentifierName:'ORDER_ID',relatedIdentifierValue:'one'}]},
   {transactionStatus:'DEFERRED',transactionType:'Refund',totalAmount:{currencyCode:'BRL',currencyAmount:-3.50},relatedIdentifiers:[{relatedIdentifierName:'ORDER_ID',relatedIdentifierValue:'one'}]},
   {transactionStatus:'RELEASED',totalAmount:{currencyCode:'USD',currencyAmount:100},relatedIdentifiers:[]},
   {transactionStatus:'RELEASED',totalAmount:{currencyCode:'BRL',currencyAmount:100},relatedIdentifiers:[]},
 ]})})
 vm.runInContext(ts.transpileModule(body,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText+';globalThis.financial={cents,amazonBilling}',mock)
 assert.equal(mock.financial.cents('0','BRL'),0)
 assert.equal(mock.financial.cents('', 'BRL'),null)
 assert.equal(mock.financial.cents(4,'USD'),null)
 const summary=await mock.financial.amazonBilling(new Date(0),new Date(),['one','two'])
 assert.equal(summary.byStatus.RELEASED.amountCents,1990)
 assert.equal(summary.byStatus.DEFERRED.amountCents,-350)
 assert.equal(summary.ordersReported,1)
 assert.equal(summary.withoutLocalOrder,1)
 assert.equal(summary.invalid,1)
 assert.equal(summary.complete,false)
})

test('reconciliation shows local-only orders separately from confirmed channel totals',async()=>{
 const local=[{marketplaceOrderId:'amazon:extra',total:10}]
 const mock=vm.createContext({Date,db:{venda:{findMany:async({where})=>where.createdAt?local:[{marketplaceOrderId:'amazon:one',total:20,status:'concluida',marketplaceStockAppliedAt:new Date()}]}}})
 vm.runInContext(ts.transpileModule(helpers,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText+';globalThis.reconcile=reconcile',mock)
 const result=await mock.reconcile('amazon',[{id:'one',total:20}],{since:new Date(0),until:new Date(),complete:true})
 assert.equal(result.localOnlyOrders,1)
 assert.equal(result.localOnlyTotal,10)
 assert.equal(result.registeredTotal,20)
})
