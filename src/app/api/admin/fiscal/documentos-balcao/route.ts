import {NextRequest} from 'next/server'
import {z} from 'zod'
import {db} from '@/lib/db'
import {getUsuarioLogado} from '@/lib/auth-cookies'
import {AuthError,authJson,readAuthBody} from '@/lib/auth-http'
import {emailFiscalManualHabilitado,enviarEmailFiscalSelecionado} from '@/lib/fiscal-nfe-email'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=30
const schema=z.object({vendaId:z.string().min(1).max(100),confirmacao:z.literal('ENVIAR DOCUMENTO FISCAL AO CLIENTE')}).strict()
export async function POST(req:NextRequest){
 try{
  const u=await getUsuarioLogado()
  if(!u||u.role!=='ADMIN')return authJson({error:'Acesso restrito.'},u?403:401)
  if(!emailFiscalManualHabilitado())return authJson({error:'Envio fiscal manual não habilitado.'},409)
  const input=schema.safeParse(await readAuthBody(req))
  if(!input.success)return authJson({error:'Confirme o envio fiscal.'},400)
  const nota=await db.notaFiscal.findUnique({where:{vendaId:input.data.vendaId},select:{modelo:true}})
  if(!nota||!['65','NFS-e'].includes(nota.modelo))return authJson({error:'Documento de balcão indisponível.'},409)
  return authJson(await enviarEmailFiscalSelecionado(input.data.vendaId))
 }catch(e){return authJson({error:e instanceof AuthError?e.message:'Não foi possível confirmar o envio do documento.'},e instanceof AuthError?e.status:409)}
}
