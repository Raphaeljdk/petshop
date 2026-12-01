import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { assertSameOrigin, authJson } from '@/lib/auth-http'
import { lerA1DeVariaveis, consultarStatusHomologacaoSefazSp, SefazComunicacaoError } from '@/lib/sefaz-sp-nfe'
import { validarCnpjA1 } from '@/lib/nfe-assinatura-a1'
import { configuracaoEmailFiscal } from '@/lib/fiscal-nfe-email'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=30
// Somente leitura. Não transmite nota, reserva número ou habilita emissão.
export async function POST(req:NextRequest){
 const user=await getUsuarioLogado()
 if(!user||user.role!=='ADMIN')return authJson({error:'Acesso restrito à administração.'},user?403:401)
 try{assertSameOrigin(req)}catch{return authJson({error:'Origem da solicitação inválida.'},403)}
 if(process.env.VERCEL_ENV!=='production'||process.env.NODE_ENV==='test')return authJson({error:'Execute no ambiente protegido de produção.'},409)
 const emailConfigurado=configuracaoEmailFiscal().configured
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
