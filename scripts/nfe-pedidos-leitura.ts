// Diagnóstico de leitura: sem gravações fiscais, de estoque ou de dados pessoais.
import { pedidoAmazonFiscal,AmazonSpApiError,amazonOrderItems } from '../src/lib/amazon-sp-api'
import { validCpfCnpj } from '../src/lib/siggma/customer'
import { emailSchema } from '../src/lib/auth-validation'
const pedidos=[{ref:'347',id:'701-2522287-7280209',total:10939,sku:'742797096780'},{ref:'348',id:'702-4732813-5829861',total:15489,sku:'886284901338'},{ref:'nova',id:'701-2351323-2895427',total:4789,sku:'9349785008421'}]
async function main(){
 if(process.env.VERCEL_ENV!=='production')throw Error('Ambiente incorreto')
 for(const p of pedidos){
  for(const incluir of [false,true]){
   try{
    const d=await pedidoAmazonFiscal(p.id,incluir),o=d.order
    const reg=o?.tax?.taxRegistrations??[]
    const docs=reg.filter(r=>r.entityType==='BUYER'&&['CPF','CNPJ'].includes(r.taxRegistrationType??'')).map(r=>(r.taxRegistrationNumber??'').replace(/\D/g,''))
    console.log(JSON.stringify({ref:p.ref,comComprador:incluir,pedidoConfere:o?.orderId===p.id,marketplaceConfere:o?.salesChannel?.marketplaceId===d.marketplaceId,valorConfere:o?.proceeds?.grandTotal?.currencyCode==='BRL'&&Math.round(Number(o.proceeds.grandTotal.amount)*100)===p.total,fulfillment:o?.fulfillment?.fulfilledBy??null,situacao:o?.fulfillment?.fulfillmentStatus??null,nota:o?.tax?.taxInvoicing?.invoiceStatus??null,registros:reg.map(r=>({tipo:r.taxRegistrationType??null,entidade:r.entityType??null,documentoPresente:!!r.taxRegistrationNumber,documentoValido:validCpfCnpj((r.taxRegistrationNumber??'').replace(/\D/g,''))})),documentoCompradorValido:docs.length===1&&validCpfCnpj(docs[0]),nomePresente:!!(o?.buyer?.buyerName||reg.some(r=>r.entityType==='BUYER'&&r.legalName)),emailValido:emailSchema.safeParse(o?.buyer?.buyerEmail).success}))
   }catch(e){console.log(JSON.stringify({ref:p.ref,comComprador:incluir,status:e instanceof AmazonSpApiError?e.status:null,codigo:e instanceof AmazonSpApiError?e.code:'consulta-falhou'}))}
  }
  try{
   const itens=await amazonOrderItems(p.id)
   console.log(JSON.stringify({ref:p.ref,itens:itens.length,skuConfere:itens.length===1&&(itens[0].sellerSku??'').replace(/^0+/,'')===p.sku,quantidade:itens.length===1?itens[0].quantity:null}))
  }catch(e){console.log(JSON.stringify({ref:p.ref,itensIndisponiveis:true,status:e instanceof AmazonSpApiError?e.status:null}))}
 }
}
main().catch(()=>{console.error('Diagnóstico não concluído.');process.exitCode=1})
