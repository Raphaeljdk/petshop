import { test } from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {conferirDocumentoBalcao} from '../src/lib/fiscal-balcao-documentos'
import {codificarDpsRestrita,interpretarNfseRestrita} from '../src/lib/nfse-restrita-transporte'
const key='35'+'2612'+'12345678000199'+'65'+'001'+'000000001'+'1'+'12345678'+'1'
const prot='135260000000001'
const xml='<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe'+key+'"><ide><mod>65</mod><tpAmb>1</tpAmb></ide></infNFe></NFe><protNFe><infProt><tpAmb>1</tpAmb><chNFe>'+key+'</chNFe><nProt>'+prot+'</nProt><cStat>100</cStat></infProt></protNFe></nfeProc>'
test('controle de exportação: identidade, modelo, ambiente e protocolo devem corresponder',()=>{
 const n={modelo:'65',status:'autorizada',emissor:'matilha_prado',chaveAcesso:key,protocolo:prot,xmlAutorizado:xml}
 assert.equal(conferirDocumentoBalcao(n).tipo,'NFC-e')
 assert.throws(()=>conferirDocumentoBalcao({...n,status:'rascunho'}))
 assert.throws(()=>conferirDocumentoBalcao({...n,xmlAutorizado:xml.replaceAll('<tpAmb>1','<tpAmb>2')}))
 assert.throws(()=>conferirDocumentoBalcao({...n,xmlAutorizado:xml.replace('<mod>65','<mod>55')}))
 assert.throws(()=>conferirDocumentoBalcao({...n,protocolo:'135260000000002'}))
})
const id='DPS'+'1'.repeat(42), ns='http://www.sped.fazenda.gov.br/nfse',chave='1'.repeat(50)
test('DPS restrita não admite produção e retorno precisa apontar para a mesma DPS',()=>{
 const dps='<DPS xmlns="'+ns+'"><infDPS Id="'+id+'"><tpAmb>2</tpAmb></infDPS></DPS>'
 assert.ok(codificarDpsRestrita(dps,id).dpsXmlGZipB64)
 assert.throws(()=>codificarDpsRestrita(dps.replace('<tpAmb>2','<tpAmb>1'),id))
 const nfse='<NFSe xmlns="'+ns+'"><infNFSe Id="NFS'+chave+'"><cStat>100</cStat>'+dps+'</infNFSe></NFSe>'
 const response={chaveAcesso:chave,nfseXmlGZipB64:gzipSync(nfse).toString('base64')}
 assert.equal(interpretarNfseRestrita(response,id).ambiente,2)
 assert.throws(()=>interpretarNfseRestrita(response,'DPS'+'2'.repeat(42)))
 assert.throws(()=>interpretarNfseRestrita({...response,chaveAcesso:'2'.repeat(50)},id))
})
