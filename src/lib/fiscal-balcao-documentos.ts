import { DOMParser } from '@xmldom/xmldom'
import { danfce, gerarPdf as pdfNfce } from '@sinete/da/nfce'
import { danfse, gerarPdf as pdfNfse } from '@sinete/da/nfse'
import { validarDocumentoXsd } from './nfe-validacao-xsd'

export type NotaBalcao = {modelo:string; status:string; emissor:string|null; chaveAcesso:string|null; protocolo:string|null; xmlAutorizado:string|null}
const NFE='http://www.portalfiscal.inf.br/nfe'
const NFSE='http://www.sped.fazenda.gov.br/nfse'
function unico(el: ReturnType<DOMParser['parseFromString']>['documentElement'], ns:string, nome:string){
 if(!el)throw Error('XML sem documento.')
 const nodes=el.getElementsByTagNameNS(ns,nome)
 if(nodes.length!==1)throw Error('Estrutura fiscal divergente.')
 return nodes[0]
}
export function conferirDocumentoBalcao(n:NotaBalcao){
 if(n.status!=='autorizada'||!n.xmlAutorizado||!n.chaveAcesso||!n.emissor||Buffer.byteLength(n.xmlAutorizado)>650000||/<!DOCTYPE|<!ENTITY/i.test(n.xmlAutorizado))throw Error('Documento autorizado indisponível.')
 const root=new DOMParser({onError:()=>{throw Error('XML fiscal inválido.')}}).parseFromString(n.xmlAutorizado,'text/xml').documentElement
 if(n.modelo==='65'){
  const key=n.chaveAcesso
  if(n.emissor!=='matilha_prado'||!/^\d{44}$/.test(key)||key.slice(20,22)!=='65'||!/^\d{15}$/.test(n.protocolo||'')||root?.localName!=='nfeProc'||root.namespaceURI!==NFE)throw Error('NFC-e não vinculada.')
  const info=unico(root,NFE,'infNFe'), prot=unico(root,NFE,'infProt')
  const t=(e:typeof root,nome:string)=>unico(e,NFE,nome).textContent?.trim()
  if(info.getAttribute('Id')!=='NFe'+key||t(info,'mod')!=='65'||t(info,'tpAmb')!=='1'||t(prot,'tpAmb')!=='1'||t(prot,'chNFe')!==key||t(prot,'nProt')!==n.protocolo||!['100','150'].includes(t(prot,'cStat')||''))throw Error('NFC-e sem autorização de produção correspondente.')
  return {tipo:'NFC-e' as const,chave:key,xml:n.xmlAutorizado}
 }
 if(n.modelo==='NFS-e'){
  const key=n.chaveAcesso
  if(n.emissor!=='matilha_prado_nfse'||!/^\d{50}$/.test(key)||root?.localName!=='NFSe'||root.namespaceURI!==NFSE)throw Error('NFS-e não vinculada.')
  const info=unico(root,NFSE,'infNFSe'), dps=unico(info,NFSE,'infDPS')
  if(info.getAttribute('Id')!=='NFS'+key||unico(info,NFSE,'cStat').textContent?.trim()!=='100'||unico(dps,NFSE,'tpAmb').textContent?.trim()!=='1')throw Error('NFS-e sem autorização de produção correspondente.')
  return {tipo:'NFS-e' as const,chave:key,xml:n.xmlAutorizado}
 }
 throw Error('Modelo fiscal não suportado.')
}
export function pdfDocumentoBalcao(n:NotaBalcao,largura:58|80=80){
 const doc=conferirDocumentoBalcao(n)
 if(doc.tipo==='NFC-e'){
  validarDocumentoXsd(doc.xml,'autorizado')
  return Buffer.from(pdfNfce(danfce(doc.xml,{largura,qrLateral:false})))
 }
 return Buffer.from(pdfNfse(danfse(doc.xml)))
}
export function documentoBalcaoProprioAutorizado(n:NotaBalcao){
 try{conferirDocumentoBalcao(n);return true}catch{return false}
}
