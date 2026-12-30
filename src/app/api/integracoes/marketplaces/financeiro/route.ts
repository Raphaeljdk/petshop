import {NextResponse} from 'next/server'
import {getUsuarioLogado} from '@/lib/auth-cookies'
import {marketplaceFinancialSnapshot} from '@/lib/marketplace-financial'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=300
export async function GET(){
  const user=await getUsuarioLogado()
  if(user?.role!=='ADMIN')return NextResponse.json({error:'Acesso negado.'},{status:403})
  try{
    const result=await marketplaceFinancialSnapshot()
    return NextResponse.json(result,{headers:{'Cache-Control':'private, no-store'}})
  }catch(error){
    console.error('[marketplace-financial] consulta falhou',error)
    return NextResponse.json({error:'Consulta financeira indisponível.'},{status:503})
  }
}
