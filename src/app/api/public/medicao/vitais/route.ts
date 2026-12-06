import {z} from 'zod'
import type {NextRequest} from 'next/server'
import {experienceBody,experienceError} from '@/lib/customer-experience'
import {privateJson} from '@/lib/management-access'
import {limitAuthAttempts} from '@/lib/auth-http'
const schema=z.object({metric:z.enum(['LCP','CLS','INP']),value:z.number().finite().nonnegative(),consent:z.literal(true)}).strict()
export async function POST(req:NextRequest){
  try{
    if(process.env.MATILHA_METRICAS_AUTORIZADAS!=='true')return privateJson({enabled:false})
    const {metric,value}=schema.parse(await experienceBody(req,256))
    const limited=await limitAuthAttempts('vitals',req.headers.get('x-vercel-forwarded-for')?.split(',')[0]||'local',240,10)
    if(limited)return limited
    console.info(JSON.stringify({event:'matilha_store_vital',metric,value}))
    return privateJson({saved:true})
  }catch(e){return experienceError(e)}
}
