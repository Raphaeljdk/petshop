import { NextRequest,NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-helpers'
import { experienceBody,experienceError } from '@/lib/customer-experience'
import { lerOperacao,operacaoRecord } from '@/lib/operacao'
import { operacaoSchema } from '@/lib/operacao-policy'
export const dynamic='force-dynamic'
const json=(v:unknown)=>NextResponse.json(v,{headers:{'Cache-Control':'no-store'}})
export async function GET(){try{
 const {config,version}=await lerOperacao()
 const user=await getUsuarioLogado()
 return json(user?.role==='ADMIN'?{config,version}:{config:{avisoAtivo:config.avisoAtivo,titulo:config.titulo,mensagem:config.mensagem,suspenso:config.suspenso,retorno:config.retorno}})
}catch(e){return experienceError(e)}}
export async function PUT(req:NextRequest){try{
 const user=await getUsuarioLogado()
 if(user?.role!=='ADMIN')return NextResponse.json({error:'Acesso restrito ao administrador.'},{status:403})
 const input=z.object({config:operacaoSchema,version:z.string().nullable(),autorizacaoReativacao:z.string().trim().min(15).max(500).optional()}).strict().parse(await experienceBody(req))
 const result=await db.$transaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('matilha-agenda-reservas'))`
  const current=await lerOperacao(tx)
  if(current.version!==input.version)return {error:'A configuração mudou. Atualize antes de salvar.',status:409}
  if(current.config.suspenso&&!input.config.suspenso&&!input.autorizacaoReativacao)return {error:'Registre a autorização expressa da Matilha Prado para reativar.',status:409}
  const row=await tx.managementAudit.create({data:{actor:user.id,action:'configurar_operacao',record:operacaoRecord,before:current.config,after:input.config}})
  if(input.autorizacaoReativacao&&!input.config.suspenso)await tx.managementAudit.create({data:{actor:user.id,action:'autorizar_reativacao',record:row.id,after:{autorizacao:input.autorizacaoReativacao}}})
  return {config:input.config,version:row.id}
 },{isolationLevel:'Serializable'})
 return 'error' in result?NextResponse.json({error:result.error},{status:result.status}):json(result)
}catch(e){return experienceError(e)}}
