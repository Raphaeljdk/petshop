import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { readAuthBody } from '@/lib/auth-http'
import { validarCamposFiscaisSimples } from '@/lib/fiscal-simples-produto'
import { cfopRevendaPorDestino } from '@/lib/nfe-destino'
export const dynamic='force-dynamic'
const reply=(d:unknown,status=200)=>NextResponse.json(d,{status,headers:{'Cache-Control':'private, no-store'}})
const select={id:true,nome:true,sku:true,ncm:true,cest:true,cfop:true,origem:true,csosn:true,unidadeFiscal:true,gtinFiscal:true,pisCst:true,cofinsCst:true,ipiCst:true,ibsCbsCst:true,ibsCbsClassTrib:true} as const
const schema=z.object({vendaId:z.string().min(1),produtoId:z.string().min(1),ncm:z.string().regex(/^\d{8}$/),cfop:z.string().regex(/^[56]\d{3}$/),origem:z.string().regex(/^[0-8]$/),csosn:z.literal('102'),cest:z.string().regex(/^\d{7}$/).or(z.literal('')),unidadeFiscal:z.string().regex(/^[A-Z0-9]{1,6}$/),gtinFiscal:z.string().min(1).max(14),pisCst:z.enum(['04','05','06','07','08','09','49']),cofinsCst:z.enum(['04','05','06','07','08','09','49']),uf:z.string().regex(/^[A-Z]{2}$/),contador:z.string().trim().min(3).max(120),referencia:z.string().trim().min(6).max(500),baseZeroCst49:z.boolean(),confirmado:z.literal(true)}).strict()
export async function GET(req:NextRequest){
 const user=await getUsuarioLogado();if(!user||user.role!=='ADMIN')return reply({error:'Acesso restrito.'},user?403:401)
 const venda=await db.venda.findUnique({where:{id:req.nextUrl.searchParams.get('vendaId')||''},select:{itens:{select:{produto:{select}}}}})
 if(!venda)return reply({error:'Venda não encontrada.'},404)
 const produtos=Array.from(new Map(venda.itens.map(i=>[i.produto.id,i.produto])).values())
 const aprovacoes=await db.nfeRealAprovacao.findMany({where:{sku:{in:produtos.flatMap(p=>p.sku?[p.sku]:[])}},include:{regra:true}})
 const hoje=new Date()
 return reply({produtos:produtos.map(p=>({...p,ufsAprovadas:aprovacoes.filter(a=>{const r=a.regra;try{return a.sku===p.sku&&r.ativo&&a.revisaoRegra.getTime()===r.atualizadoEm.getTime()&&(!r.vigenteDesde||r.vigenteDesde<=hoje)&&(!r.vigenteAte||r.vigenteAte>=hoje)&&p.ncm===r.ncm&&p.origem===r.origem&&p.csosn===r.csosn&&p.cest===r.cest&&p.pisCst===r.pisCst&&p.cofinsCst===r.cofinsCst&&cfopRevendaPorDestino(p.cfop||'',r.ufDestino)===r.cfop}catch{return false}}).map(a=>a.regra.ufDestino)}))})
}
export async function POST(req:NextRequest){
 const user=await getUsuarioLogado();if(!user||user.role!=='ADMIN')return reply({error:'Acesso restrito.'},user?403:401)
 try{
  const d=schema.parse(await readAuthBody(req)), cfop=cfopRevendaPorDestino(d.cfop,d.uf)
  if(!['5102','6108'].includes(cfop))return reply({error:'Esta operação exige revisão fiscal específica.'},400)
  if([d.pisCst,d.cofinsCst].includes('49')&&!d.baseZeroCst49)return reply({error:'CST 49 exige aprovação explícita da base e alíquota zero.'},400)
  const campos={ncm:d.ncm,cfop:d.cfop,origem:d.origem,csosn:d.csosn,cest:d.cest||null,unidadeFiscal:d.unidadeFiscal,gtinFiscal:d.gtinFiscal,pisCst:d.pisCst,cofinsCst:d.cofinsCst}
  if(validarCamposFiscaisSimples(campos).length)return reply({error:'Classificação inválida.'},400)
  await db.$transaction(async tx=>{
   const venda=await tx.venda.findUnique({where:{id:d.vendaId},select:{canal:true,status:true,mercadoPagoStatus:true,itens:{where:{produtoId:d.produtoId},select:{produto:{select}}},notaFiscal:true,reservaNfe:true}})
   const p=venda?.itens[0]?.produto
   if(!p?.sku||!venda||venda.status!=='concluida'||venda.mercadoPagoStatus&&venda.mercadoPagoStatus!=='approved'||!['site','amazon'].includes(venda.canal)||venda.reservaNfe||venda.notaFiscal&&(venda.notaFiscal.status!=='rascunho'||venda.notaFiscal.chaveAcesso||venda.notaFiscal.emissorDocumentoId||venda.notaFiscal.emissaoSolicitadaEm||venda.notaFiscal.numero||venda.notaFiscal.protocolo))throw Error('Pedido ou SKU não elegível para cadastro fiscal.')
   if(p.ipiCst||p.ibsCbsCst||p.ibsCbsClassTrib)throw Error('Produto com grupos tributários adicionais; revise na central fiscal.')
   const empresa=await tx.configuracaoFiscal.findUnique({where:{id:'matilha-prado'}})
   if(empresa?.regimeTributario!=='1'||empresa.apuracaoTributaria!=='PGDAS_D')throw Error('Confira o regime tributário do emitente.')
   const key={ncm:d.ncm,cfop,origem:d.origem,ufDestino:d.uf,indicadorIE:'9'}
   let regra=await tx.regraFiscalAprovada.findUnique({where:{ncm_cfop_ufDestino_origem_indicadorIE:key}})
   const taxaPis=d.pisCst==='49'?0:null,taxaCofins=d.cofinsCst==='49'?0:null
   if(!regra)regra=await tx.regraFiscalAprovada.create({data:{...key,csosn:d.csosn,cest:campos.cest,pisCst:d.pisCst,cofinsCst:d.cofinsCst,aliquotaPis:taxaPis,aliquotaCofins:taxaCofins,contadorResponsavel:d.contador,referencia:d.referencia}})
   if(!regra.ativo||regra.vigenteDesde&&regra.vigenteDesde>new Date()||regra.vigenteAte&&regra.vigenteAte<new Date()||regra.csosn!==d.csosn||regra.cest!==campos.cest||regra.pisCst!==d.pisCst||regra.cofinsCst!==d.cofinsCst||regra.aliquotaPis!==taxaPis||regra.aliquotaCofins!==taxaCofins||regra.ipiCst||regra.ibsCbsCst||regra.ibsCbsClassTrib||[regra.aliquotaIcmsSt,regra.aliquotaFcpSt,regra.aliquotaIpi,regra.aliquotaIbsUf,regra.aliquotaIbsMun,regra.aliquotaCbs].some(v=>v!=null))throw Error('Existe regra incompatível ou especial. Revise com a contabilidade; nenhuma regra foi sobrescrita.')
   await tx.produto.update({where:{id:p.id},data:campos})
   const aprovacao={referencia:d.referencia,revisaoRegra:regra.atualizadoEm,baseZeroCst49:d.baseZeroCst49}
   await tx.nfeRealAprovacao.upsert({where:{regraId_sku:{regraId:regra.id,sku:p.sku}},create:{regraId:regra.id,sku:p.sku,...aprovacao},update:aprovacao})
  },{isolationLevel:'Serializable'})
  return reply({ok:true})
 }catch(e){return reply({error:e instanceof z.ZodError?'Confira os campos e a aprovação contábil.':e instanceof Error&&!('code' in e)?e.message:'Não foi possível salvar a classificação. Confira os dados.'},409)}
}
