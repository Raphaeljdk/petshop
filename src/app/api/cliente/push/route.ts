import { NextRequest,NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { portalCliente } from '@/lib/portal-care'
import { experienceBody,experienceError } from '@/lib/customer-experience'
import { pushConfig,pushSubscription } from '@/lib/portal-push'
const headers={'Cache-Control':'private, no-store'}
export async function GET(){try{await portalCliente();return NextResponse.json({publicKey:pushConfig()?.publicKey??null},{headers})}catch(e){return experienceError(e)}}
export async function PUT(req:NextRequest){
  try{const {clienteId}=await portalCliente()
    if(!pushConfig())return NextResponse.json({error:'Push indisponível.'},{status:503,headers})
    const {endpoint,keys}=pushSubscription.parse(await experienceBody(req))
    await db.portalPushSubscription.upsert({where:{endpoint},create:{clienteId,endpoint,...keys},update:{clienteId,...keys}})
    return NextResponse.json({ok:true},{headers})
  }catch(e){return experienceError(e)}
}
export async function DELETE(req:NextRequest) {
  try{const {clienteId}=await portalCliente(),{endpoint}=z.object({endpoint:z.string().max(2500)}).parse(await experienceBody(req))
    await db.portalPushSubscription.deleteMany({where:{clienteId,endpoint}})
    return NextResponse.json({ok:true},{headers})
  }catch(e){return experienceError(e)}
}
