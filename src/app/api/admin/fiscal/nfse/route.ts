import { NextResponse } from 'next/server'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { db } from '@/lib/db'
import { lerA1DeVariaveis } from '@/lib/sefaz-sp-nfe'
import { validarCnpjA1 } from '@/lib/nfe-assinatura-a1'
import { consultarConvenioNfse } from '@/lib/nfse-parametros'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=30
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(){
 const u=await getUsuarioLogado()
 if(!u||u.role!=='ADMIN')return reply({error:'Acesso restrito.'},u?403:401)
 try{
  const empresa=await db.configuracaoFiscal.findUnique({where:{id:'matilha-prado'},select:{codigoMunicipio:true,cnpj:true}})
  const municipio=empresa?.codigoMunicipio??'',cnpj=empresa?.cnpj?.replace(/\D/g,'')??''
  if(!/^\d{7}$/.test(municipio)||!/^\d{14}$/.test(cnpj))return reply({error:'Complete o CNPJ e município do emitente.'},409)
  const cred=lerA1DeVariaveis({SEFAZ_NFE_A1_PFX_BASE64:process.env.SEFAZ_NFE_A1_PFX_BASE64,SEFAZ_NFE_A1_SENHA:process.env.SEFAZ_NFE_A1_SENHA})
  validarCnpjA1(cred.pfx,cred.passphrase,cnpj)
  const resultado=await consultarConvenioNfse(municipio,cred)
  const ok=resultado.status>=200&&resultado.status<300&&resultado.dados!==null
  return reply({ok,ambiente:'producao_restrita',municipio,statusHttp:resultado.status, parametros:ok?resultado.dados:null,mensagem:ok?'Consulta recebida. Revise os parâmetros com a contabilidade; nenhuma NFS-e foi emitida.':'O ambiente restrito não confirmou os parâmetros. Verifique o acesso e a documentação oficial.'})
 }catch{return reply({error:'Não foi possível consultar a NFS-e em homologação. Confira certificado, conexão e cadastro do emitente.'},503)}
}
