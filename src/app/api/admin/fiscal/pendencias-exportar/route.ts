import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { exportarPendenciasFiscais } from '@/lib/fiscal-pendencias-csv'
export const dynamic='force-dynamic'
export async function GET(){
 const u=await getUsuarioLogado()
 if(!u||u.role!=='ADMIN')return NextResponse.json({error:'Acesso restrito.'},{status:u?403:401})
 const produtos=await db.produto.findMany({where:{ativo:true},orderBy:{nome:'asc'},select:{id:true,nome:true,sku:true,categoria:true,ncm:true,cest:true,cfop:true,origem:true,csosn:true,unidadeFiscal:true,gtinFiscal:true,pisCst:true,cofinsCst:true,ipiCst:true,ibsCbsCst:true,ibsCbsClassTrib:true}})
 return new NextResponse(exportarPendenciasFiscais(produtos),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="pendencias-fiscais-matilha.csv"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
}
