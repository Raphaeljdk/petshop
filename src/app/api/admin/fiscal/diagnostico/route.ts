import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { assertSameOrigin, authJson } from '@/lib/auth-http'
import { lerA1DeVariaveis, consultarStatusHomologacaoSefazSp, SefazComunicacaoError } from '@/lib/sefaz-sp-nfe'
import { validarCnpjA1 } from '@/lib/nfe-assinatura-a1'
import { configuracaoEmailFiscal } from '@/lib/fiscal-nfe-email'
import { emailSchema } from '@/lib/auth-validation'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=30
// Somente leitura. Não transmite nota, reserva número ou habilita emissão.
export async function POST(req:NextRequest){
 const user=await getUsuarioLogado()
 if(!user||user.role!=='ADMIN')return authJson({error:'Acesso restrito à administração.'},user?403:401)
 try{assertSameOrigin(req)}catch{return authJson({error:'Origem da solicitação inválida.'},403)}
 if(process.env.VERCEL_ENV!=='production'||process.env.NODE_ENV==='test')return authJson({error:'Execute no ambiente protegido de produção.'},409)
 const cfg=configuracaoEmailFiscal()
 const emailConfigurado=cfg.configured
 const body=await req.json().catch(()=>null)
 if(body?.acao==='teste_email'){
  if(body.confirmacao!=='ENVIAR TESTE AO MEU EMAIL')return authJson({error:'Confirme o envio de teste.'},400)
  const destinatario=emailSchema.safeParse(user.email)
  if(!cfg.configured||!destinatario.success)return authJson({error:'Remetente ou destinatário administrativo indisponível.'},409)
  try{
   const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+cfg.key,'Content-Type':'application/json','Idempotency-Key':'diagnostico-fiscal-'+user.id+'-'+new Date().toISOString().slice(0,10)},body:JSON.stringify({from:cfg.from,to:[destinatario.data],subject:'Matilha Prado — teste de envio fiscal',text:'Teste técnico do remetente fiscal. Nenhuma NF-e foi emitida e nenhum documento de cliente foi enviado.',attachments:[{filename:'teste-sem-valor-fiscal.xml',content:Buffer.from('<teste>SEM VALOR FISCAL</teste>').toString('base64')}]}),signal:AbortSignal.timeout(12000)})
   const result=await response.json().catch(()=>null)
   if(!response.ok||typeof result?.id!=='string')return authJson({error:'O Resend não confirmou o envio de teste.',codigo:response.status},409)
   return authJson({aceito:true,id:result.id,observacao:'Aceito pelo Resend; confirme o recebimento na caixa de entrada.'})
  }catch{return authJson({error:'Não foi possível confirmar o envio de teste.'},503)}
 }
 if(body?.acao!=='diagnostico')return authJson({error:'Ação inválida.'},400)
 try{
  const e=await db.configuracaoFiscal.findUniqueOrThrow({where:{id:'matilha-prado'},select:{cnpj:true,uf:true}})
  if(!e.cnpj||e.uf!=='SP')return authJson({error:'Emitente incompatível.'},409)
  const cred=lerA1DeVariaveis({SEFAZ_NFE_A1_PFX_BASE64:process.env.SEFAZ_NFE_A1_PFX_BASE64,SEFAZ_NFE_A1_SENHA:process.env.SEFAZ_NFE_A1_SENHA})
  const a1=validarCnpjA1(cred.pfx,cred.passphrase,e.cnpj)
  try{
   const status=await consultarStatusHomologacaoSefazSp(cred)
   return authJson({a1,sefaz:{disponivel:status.disponivel,codigo:status.codigo},emailConfigurado})
  }catch(err){return authJson({a1,sefaz:{disponivel:false,categoria:err instanceof SefazComunicacaoError?err.categoria:'falha-de-consulta'},emailConfigurado})}
 }catch{return authJson({a1:{corresponde:false},sefaz:{disponivel:false},emailConfigurado,error:'Não foi possível validar o A1 do servidor.'},409)}
}
