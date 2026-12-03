import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { AuthError } from '@/lib/auth-http'
import { portalCliente } from '@/lib/portal-care'
import { experienceError } from '@/lib/customer-experience'
import { authorizedInvoiceXml } from '@/lib/fiscal-nfe-email'
import { snapshot,baixarDocumentoMeli,consultarNotaMeli } from '@/lib/mercado-livre-fiscal'
export const dynamic='force-dynamic'
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){
  try{
    const {clienteId}=await portalCliente(),{id}=await params,format=req.nextUrl.searchParams.get('tipo')
    if(format!=='xml' && format!=='danfe')throw new AuthError('Formato inválido.',400)
    const sale=await db.venda.findFirst({where:{id,clienteId},select:{canal:true,marketplaceOrderId:true,notaFiscal:true}})
    const note=sale?.notaFiscal,missing=()=>new AuthError('Documento fiscal indisponível.',404)
    if(!sale || !note || note.status!=='autorizada' || note.canceladaEm)throw missing()
    let data:ArrayBuffer|Uint8Array<ArrayBuffer>
    if(format==='xml' && note.xmlAutorizado && authorizedInvoiceXml(note))data=new TextEncoder().encode(note.xmlAutorizado)
    else{
      const order=/^mercadolivre:(\d{8,20})$/.exec(sale.marketplaceOrderId||'')
      if(!order||!['mercadolivre','mercado_livre'].includes(sale.canal)||note.emissor!=='mercado_livre')throw missing()
      const invoice=await consultarNotaMeli(order[1]);if(!invoice)throw missing()
      const snap=snapshot(invoice),path=format==='xml'?snap.xmlPath:snap.danfePath
      if(!path||snap.status!=='autorizada'||snap.documentoId!==note.emissorDocumentoId||!note.chaveAcesso||snap.chaveAcesso!==note.chaveAcesso||snap.protocolo!==note.protocolo)throw missing()
      data=await baixarDocumentoMeli(path,format)
    }
    return new Response(data,{headers:{'Content-Type':format==='xml'?'application/xml':'application/pdf','Content-Disposition':'attachment; filename="nota-fiscal.'+(format==='xml'?'xml':'pdf')+'"','Cache-Control':'private, no-store','Content-Security-Policy':'sandbox','X-Content-Type-Options':'nosniff'}})
  }catch(e){const r=experienceError(e);r.headers.set('Cache-Control','private, no-store');return r}
}
