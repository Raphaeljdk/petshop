import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { pdfDocumentoBalcao, conferirDocumentoBalcao } from '@/lib/fiscal-balcao-documentos'
import { getUsuarioLogado } from '@/lib/auth-cookies'

export const dynamic = 'force-dynamic'
const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
export async function GET(req: NextRequest) {
  const user = await getUsuarioLogado(true)
  if (!user || !['ADMIN','CONTADOR'].includes(user.role)) return NextResponse.json({error:'Acesso negado.'},{status:user?403:401})
  const pdfId=req.nextUrl.searchParams.get('pdf')
  const notaId = pdfId||req.nextUrl.searchParams.get('xml')
  if(notaId){
    const nota=await db.notaFiscal.findUnique({where:{id:notaId},select:{modelo:true,emissor:true,protocolo:true,xmlAutorizado:true,status:true,chaveAcesso:true}})
    if(!nota?.xmlAutorizado||!['autorizada','cancelada'].includes(nota.status))return NextResponse.json({error:'XML autorizado não armazenado.'},{status:404})
    if(pdfId){
      try{
       const largura=req.nextUrl.searchParams.get('largura')||'80'
       if(!['58','80'].includes(largura))return NextResponse.json({error:'Largura inválida.'},{status:400,headers})
       const doc=conferirDocumentoBalcao(nota)
       return new NextResponse(new Uint8Array(pdfDocumentoBalcao(nota,largura==='58'?58:80)),{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':'inline; filename="documento-'+doc.chave+'.pdf"'}})
      }catch{return NextResponse.json({error:'PDF autorizado indisponível.'},{status:409,headers})}
    }
    if(['65','NFS-e'].includes(nota.modelo)){
     try{conferirDocumentoBalcao(nota)}catch{return NextResponse.json({error:'Documento fiscal não confirmado.'},{status:409,headers})}
    }
    return new NextResponse(nota.xmlAutorizado,{headers:{...headers,'Content-Type':'application/xml; charset=utf-8','Content-Disposition':'attachment; filename="nota-'+(nota.chaveAcesso?.replace(/\D/g,'')||'fiscal')+'.xml"'}})
  }
  const mes=req.nextUrl.searchParams.get('mes')||new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'}).slice(0,7)
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)||Number(mes.slice(0,4))<2000||Number(mes.slice(0,4))>2100)return NextResponse.json({error:'Mês inválido.'},{status:400})
  const inicio=new Date(mes+'-01T00:00:00-03:00')
  const fim=new Date(inicio);fim.setUTCMonth(fim.getUTCMonth()+1)
  const where={createdAt:{gte:inicio,lt:fim}}
  const vendaSelect={id:true,createdAt:true,total:true,canal:true,status:true,notaFiscal:{select:{id:true,modelo:true,status:true,numero:true,serie:true,chaveAcesso:true,autorizadaEm:true}}} as const
  const [total,items,resumo]=await Promise.all([
    db.venda.count({where}),
    db.venda.findMany({where,select:vendaSelect,orderBy:[{createdAt:'desc'},{id:'desc'}],take:5000}),
    db.venda.groupBy({by:['status','canal'],where,_sum:{total:true},_count:{_all:true}}),
  ])
  const notasXml=await db.notaFiscal.findMany({where:{vendaId:{in:items.map(x=>x.id)},status:{in:['autorizada','cancelada']},xmlAutorizado:{not:null}},select:{id:true}})
  return NextResponse.json({mes,total,items,resumo,xmlIds:notasXml.map(n=>n.id),truncado:total>items.length},{headers})
}
