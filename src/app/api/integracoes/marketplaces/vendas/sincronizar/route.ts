import { NextRequest, NextResponse } from 'next/server'
import { assertSameOrigin } from '@/lib/auth-http'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { marketplaceSyncStatus,runMarketplacesSync } from '@/lib/marketplace-auto-sync'
import { stockWritesEnabled } from '@/lib/marketplace-stock-safety'
import { db } from '@/lib/db'

export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=300

async function admin(){
  const user=await getUsuarioLogado()
  return user?.role==='ADMIN'
}
export async function GET(){
  if(!await admin())return NextResponse.json({error:'Acesso negado'},{status:403})
  const [status,issues]=await Promise.all([
    marketplaceSyncStatus(),
    db.marketplaceStockIssue.findMany({where:{resolvedAt:null},
      orderBy:{updatedAt:'desc'},take:12,select:{channel:true,title:true,category:true,
        error:true,retryAfter:true,updatedAt:true}}),
  ])
  return NextResponse.json({enabled:true,stockWritesEnabled:stockWritesEnabled(),intervalMinutes:30,mode:'eventos_consulta_diaria_e_painel',status,issues},
    {headers:{'Cache-Control':'private, no-store'}})
}
export async function POST(req:NextRequest){
  if(!await admin())return NextResponse.json({error:'Acesso negado'},{status:403})
  try{assertSameOrigin(req)}catch{return NextResponse.json({error:'Origem inválida.'},{status:403})}
  try{
    const mode=req.nextUrl.searchParams.get('mode')
    if(mode&&!['historical','auto'].includes(mode))return NextResponse.json({error:'Modo inválido.'},{status:400})
    const result=await runMarketplacesSync({backfill:mode==='historical',onlyIfStale:mode==='auto'})
    return NextResponse.json(result,{status:result.ok?200:207,
      headers:{'Cache-Control':'private, no-store'}})
  }catch(error){
    console.error('[marketplace/sync] erro',error)
    return NextResponse.json({error:'Falha na sincronização. Consulte o histórico da integração.'},{status:503})
  }
}
