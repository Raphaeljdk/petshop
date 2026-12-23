import {request} from 'node:https'
import {gzipSync,gunzipSync} from 'node:zlib'
import {DOMParser,XMLSerializer} from '@xmldom/xmldom'
import {SignedXml} from 'xml-crypto'
import {extrairCertificadoA1} from './nfe-assinatura-a1'
import {NFSE_RESTRITA} from './nfse-parametros'
const NS='http://www.sped.fazenda.gov.br/nfse', DS='http://www.w3.org/2000/09/xmldsig#'
type Cred={pfx:Buffer;passphrase:string}
const parse=(xml:string)=>{
 if(Buffer.byteLength(xml)>500000||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('XML fiscal inválido.')
 return new DOMParser({onError:()=>{throw Error('XML fiscal malformado.')}}).parseFromString(xml,'text/xml')
}
export function conferirDpsRestrita(xml:string,id:string){
 if(!/^DPS\d{42}$/.test(id))throw Error('Identificador DPS inválido.')
 const d=parse(xml),root=d.documentElement,inf=d.getElementsByTagNameNS(NS,'infDPS'),amb=d.getElementsByTagNameNS(NS,'tpAmb')
 if(root?.namespaceURI!==NS||root.localName!=='DPS'||inf.length!==1||inf[0].parentNode!==root||inf[0].getAttribute('Id')!==id||amb.length!==1||amb[0].textContent!=='2')throw Error('Somente DPS nacional de produção restrita, com ID correspondente.')
 return d
}
export function codificarDpsRestrita(xml:string,id:string){
 conferirDpsRestrita(xml,id)
 return {dpsXmlGZipB64:gzipSync(Buffer.from(xml,'utf8')).toString('base64')}
}
async function api(path:string,cred:Cred,body?:{dpsXmlGZipB64:string}){
 const data=body?JSON.stringify(body):undefined
 return new Promise<{status:number;dados:unknown}>((resolve,reject)=>{
  const req=request(new URL(NFSE_RESTRITA+path),{method:data?'POST':'GET',pfx:cred.pfx,passphrase:cred.passphrase,rejectUnauthorized:true,minVersion:'TLSv1.2',headers:{Accept:'application/json',...(data?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)}:{})}},res=>{
   const chunks:Buffer[]=[];let total=0
   res.on('data',(c:Buffer)=>{total+=c.length;if(total>800000){req.destroy(Error('Resposta fiscal excessiva.'));return}chunks.push(c)})
   res.on('error',reject)
   res.on('end',()=>{try{resolve({status:res.statusCode||0,dados:JSON.parse(Buffer.concat(chunks).toString('utf8'))})}catch{reject(Error('Resposta fiscal inválida. Consulte o mesmo ID DPS.'))}})
  })
  req.setTimeout(25000,()=>req.destroy(Error('Tempo excedido. Consulte a DPS antes de nova tentativa.')))
  req.on('error',reject);req.end(data)
 })
}
/** Consulta não cria documento. */
export async function consultarDpsRestrita(id:string,cred:Cred){
 if(!/^DPS\d{42}$/.test(id))throw Error('ID DPS inválido.')
 // A consulta usa o identificador completo da DPS.
 return api('/dps/'+id,cred)
}
export function interpretarNfseRestrita(dados:unknown,id:string){
 if(!dados||typeof dados!=='object')throw Error('Resposta NFS-e inválida.')
 const r=dados as {chaveAcesso?:unknown;idDps?:unknown;nfseXmlGZipB64?:unknown}
 if(typeof r.chaveAcesso!=='string'||!/^\d{50}$/.test(r.chaveAcesso)||typeof r.nfseXmlGZipB64!=='string'||r.nfseXmlGZipB64.length>800000)throw Error('Autorização NFS-e não confirmada; consultar a DPS.')
 const xml=gunzipSync(Buffer.from(r.nfseXmlGZipB64,'base64'),{maxOutputLength:500000}).toString('utf8'),d=parse(xml)
 const root=d.documentElement,inf=d.getElementsByTagNameNS(NS,'infNFSe'),dps=d.getElementsByTagNameNS(NS,'infDPS'),amb=d.getElementsByTagNameNS(NS,'tpAmb'),stat=d.getElementsByTagNameNS(NS,'cStat')
 if(root?.namespaceURI!==NS||root.localName!=='NFSe'||inf.length!==1||inf[0].getAttribute('Id')!=='NFS'+r.chaveAcesso||dps.length!==1||dps[0].getAttribute('Id')!==id||amb.length!==1||amb[0].textContent!=='2'||stat.length!==1||stat[0].textContent!=='100')throw Error('NFS-e não corresponde à DPS de teste.')
 return {chave:r.chaveAcesso,xml,ambiente:2 as const}
}
/** Não é acionado pelo checkout. Integrador deve fornecer a reserva persistida e
 * validação XSD vigente aprovada, sem reemitir automaticamente após timeout.
 */
export async function emitirDpsRestrita(reserva:{id:string;xmlAssinado:string},cnpj:string,cred:Cred,validarXsd:(xml:string)=>void){
 if(process.env.NFSE_RESTRITA_ENVIO_ENABLED!=='true'||process.env.NODE_ENV==='test')throw Error('Envio de DPS restrito não liberado.')
 const xml=reserva.xmlAssinado,d=conferirDpsRestrita(xml,reserva.id)
 if(!/^\d{14}$/.test(cnpj)||reserva.id.slice(11,25)!==cnpj)throw Error('Emitente da DPS divergente.')
 const sig=d.getElementsByTagNameNS(DS,'Signature'),refs=d.getElementsByTagNameNS(DS,'Reference')
 if(sig.length!==1||sig[0].parentNode!==d.documentElement||refs.length!==1||refs[0].getAttribute('URI')!=='#'+reserva.id)throw Error('Assinatura DPS divergente.')
 const chaves=extrairCertificadoA1(cred.pfx,cred.passphrase,cnpj)
 const v=new SignedXml({publicCert:chaves.certificadoPem,getCertFromKeyInfo:()=>null})
 v.loadSignature(new XMLSerializer().serializeToString(sig[0]))
 if(!v.checkSignature(xml)||v.getSignedReferences().length!==1)throw Error('Assinatura DPS inválida.')
 validarXsd(xml)
 const r=await api('/nfse',cred,codificarDpsRestrita(xml,reserva.id))
 if(r.status<200||r.status>=300)throw Error('NFS-e não confirmada; consultar o mesmo ID antes de tentar novamente.')
 return interpretarNfseRestrita(r.dados,reserva.id)
}
