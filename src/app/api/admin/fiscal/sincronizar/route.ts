import { NextRequest, NextResponse } from 'next/server'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { assertSameOrigin } from '@/lib/auth-http'
import { runMarketplacesSync } from '@/lib/marketplace-auto-sync'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=300
export async function POST(req:NextRequest){
 const user=await getUsuarioLogado()
 if(!user||user.role!=='ADMIN')return NextResponse.json({error:'Acesso restrito à administração.'},{status:user?403:401})
 try{assertSameOrigin(req)}catch{return NextResponse.json({error:'Origem inválida.'},{status:403})}
 try{
  const result=await runMarketplacesSync({force:false})
  return NextResponse.json(result,{status:result.ok?200:207,headers:{'Cache-Control':'private, no-store'}})
 }catch{return NextResponse.json({error:'Não foi possível atualizar os pedidos. Consulte a integração antes de repetir.'},{status:503})}
}
