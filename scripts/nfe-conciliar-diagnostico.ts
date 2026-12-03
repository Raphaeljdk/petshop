// Consulta protegida de produção; nunca emite, cancela ou reserva NF-e.
// Atualiza somente o documento do comprador de pedido Amazon confirmado pela própria API.
import { PrismaClient } from '@prisma/client'
import { DOMParser } from '@xmldom/xmldom'
import { lerA1DeVariaveis, classificarErroTransporteSefaz } from '../src/lib/sefaz-sp-nfe'
import { enviarSoapProducao } from '../src/lib/sefaz-sp-nfe-homologacao'
import { consultaReal, NFE_NS } from '../src/lib/nfe-real-protocolo'
import { pedidoAmazonFiscal, amazonOrdersUpdatedSince, amazonOrderItems, AmazonSpApiError } from '../src/lib/amazon-sp-api'
import { documentoAmazonParaConciliacao, normalizarSkuNfe } from '../src/lib/nfe-externa-conciliacao'
const db=new PrismaClient()
async function verificar(){
 if(process.env.VERCEL_ENV!=='production')throw Error('Ambiente incorreto')
 const seq=await db.nfeRealSequencia.findFirstOrThrow({where:{serie:2,ambiente:1}})
 const ref=seq.referenciaNumeracao
 const chaves=Array.from(ref.matchAll(/NF-e (347|348) chave (\d{44}) protocolo (\d{15})/g))
 if(chaves.length!==2)throw Error('Referências fiscais incompletas')
 const cred=lerA1DeVariaveis({SEFAZ_NFE_A1_PFX_BASE64:process.env.SEFAZ_NFE_A1_PFX_BASE64,SEFAZ_NFE_A1_SENHA:process.env.SEFAZ_NFE_A1_SENHA})
 for(const [,numero,chave,protocolo] of chaves){
  try{
   const resposta=await enviarSoapProducao('consulta',consultaReal(chave,null).xml,cred)
   const doc=new DOMParser({onError:()=>{throw Error('XML inválido')}}).parseFromString(resposta,'application/xml')
   const ret=doc.getElementsByTagNameNS(NFE_NS,'retConsSitNFe')[0]
   const inf=ret?.getElementsByTagNameNS(NFE_NS,'infProt')[0]
   const valor=(el:any,n:string)=>Array.from(el?.childNodes??[]).find((x:any)=>x.namespaceURI===NFE_NS&&x.localName===n) as {textContent?:string}|undefined
   const txt=(el:any,n:string)=>valor(el,n)?.textContent?.trim()
   const codigo=txt(ret,'cStat')
   const autorizada=!!ret&&txt(ret,'tpAmb')==='1'&&txt(ret,'chNFe')===chave&&['100','150'].includes(codigo??'')&&!!inf&&txt(inf,'tpAmb')==='1'&&txt(inf,'chNFe')===chave&&txt(inf,'nProt')===protocolo&&['100','150'].includes(txt(inf,'cStat')??'')&&!Array.from(ret.getElementsByTagNameNS(NFE_NS,'tpEvento')).some(x=>x.textContent?.trim()==='110111')
   console.log(JSON.stringify({nota:Number(numero),sefazProducao:{codigo:codigo??null,autorizada,protocoloConfere:txt(inf,'nProt')===protocolo}}))
  }catch(e){const err=classificarErroTransporteSefaz(e);console.log(JSON.stringify({nota:Number(numero),sefazProducao:{autorizada:false,categoria:err.categoria,codigoTecnico:err.codigoTecnico}}))}
 }
 try{
  const vendas=await db.venda.findMany({where:{canal:'amazon',status:'concluida',total:109.39,createdAt:{gte:new Date('2026-11-27T00:00:00Z'),lt:new Date('2026-11-28T00:00:00Z')},itens:{some:{produto:{sku:'742797096780'}}}},include:{cliente:true,itens:{include:{produto:true}}}})
  if(vendas.length!==1)console.log(JSON.stringify({nota:347,amazon:{candidatos:vendas.length}}))
  else{
   const v=vendas[0],id=v.marketplaceOrderId?.replace(/^amazon:/,'')
   if(!id||v.itens.length!==1||v.itens[0].quantidade!==1)throw Error('Pedido divergente')
   const resultado=await pedidoAmazonFiscal(id,true)
   const documento=documentoAmazonParaConciliacao(id,v.total,resultado)
   if([v.marketplaceBuyerDocument,v.cliente?.cpfCnpj].filter(Boolean).some(d=>d!.replace(/\D/g,'')!==documento))throw Error('Documento existente divergente')
   const atualizada=await db.venda.updateMany({where:{id:v.id,marketplaceOrderId:v.marketplaceOrderId,total:v.total,marketplaceBuyerDocument:null},data:{marketplaceBuyerDocument:documento}})
   console.log(JSON.stringify({nota:347,amazon:{documentoConfirmado:true,cadastroEnriquecido:atualizada.count===1}}))
  }
 }catch(e){console.log(JSON.stringify({nota:347,amazon:{documentoConfirmado:false,status:e instanceof AmazonSpApiError?e.status:null,codigo:e instanceof AmazonSpApiError?e.code:'sem-confirmacao'}}))}
 try{
  const lista=await amazonOrdersUpdatedSince(new Date('2026-11-26T00:00:00-03:00'),300)
  const candidatos=lista.orders.filter(o=>Math.round(o.total*100)===15489&&new Date(o.purchaseDate)<new Date('2026-11-28T00:00:00-03:00')).slice(0,10)
  const encontrados=[]
  for(const o of candidatos){const itens=await amazonOrderItems(o.orderId);if(itens.length===1&&normalizarSkuNfe(itens[0].sellerSku??'')==='886284901338'&&itens[0].quantity===1)encontrados.push(o.orderId)}
  console.log(JSON.stringify({nota:348,amazon:{pedidosAnalisados:lista.orders.length,truncado:lista.truncated,candidatos:encontrados}}))
 }catch(e){console.log(JSON.stringify({nota:348,amazon:{status:e instanceof AmazonSpApiError?e.status:null,codigo:e instanceof AmazonSpApiError?e.code:'sem-confirmacao'}}))}
}
verificar().catch(()=>{console.error('Diagnóstico não concluído.');process.exitCode=1}).finally(()=>db.$disconnect())
