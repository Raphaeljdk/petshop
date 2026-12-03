import { NextRequest,NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { AuthError } from '@/lib/auth-http'
import { experienceBody,experienceError } from '@/lib/customer-experience'
import { currentStage,groomingStages } from '@/lib/grooming-stages'
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}){
  try {
    const user=await getUsuarioLogado()
    if(!user||!['ADMIN','KANBAN'].includes(user.role))throw new AuthError('Acesso restrito à equipe.',403)
    const {id}=await params, {stage}=z.object({stage:z.enum(['aguardando','banho','secagem','finalizacao','pronto'])}).strict().parse(await experienceBody(req)),action='etapa_'+stage
    await db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "Processo" WHERE "id"=${id} FOR UPDATE`
      const f=await tx.atendimentoFicha.findUnique({where:{processoId:id},select:{id:true,clienteId:true,checkinStatus:true,checkoutFinalizadoAt:true,processo:{select:{status:true}},eventos:{where:{acao:{startsWith:'etapa_'}},select:{acao:true}}}})
      if(!f)throw new AuthError('Ficha não encontrada.',404)
      if(f.eventos.some(e=>e.acao===action))return
      if(f.checkinStatus!=='aceito'||f.checkoutFinalizadoAt||['finalizado','cancelado'].includes(f.processo.status))throw new AuthError('A etapa exige check-in aceito e atendimento aberto.',409)
      const index=groomingStages.findIndex(([k])=>k===stage)
      if(index<=currentStage(f.eventos))throw new AuthError('Uma etapa posterior já foi registrada.',409)
      await tx.atendimentoFichaEvento.create({data:{fichaId:f.id,actorId:user.id,acao:action,resumo:groomingStages[index][1]}})
      if(stage==='pronto'){
        const prefs=await tx.portalClientPreferences.findUnique({where:{clienteId:f.clienteId}})
        if(prefs?.remindersInApp!==false)await tx.portalMessageDelivery.createMany({data:[{clienteId:f.clienteId,uniqueKey:'pet-pronto:'+id,channel:'app',kind:'retirada',text:'Seu pet está pronto para retirada.',status:'enviado',sentAt:new Date()}],skipDuplicates:true})
      }
    })
    return NextResponse.json({ok:true},{headers:{'Cache-Control':'private, no-store'}})
  }catch(e){return experienceError(e)}
}
