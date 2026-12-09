import {test} from 'node:test'
import assert from 'node:assert/strict'
import {exportarPendenciasFiscais} from '../src/lib/fiscal-pendencias-csv'
import {urlConvenioNfse} from '../src/lib/nfse-parametros'
test('exporta pendências sem presumir códigos e protege fórmulas',()=>{
 const csv=exportarPendenciasFiscais([{id:'1',nome:'=HYPERLINK("x")',sku:'123',categoria:'Pet',ncm:null},{id:'2',nome:'Completo',sku:'456',categoria:'Pet',ncm:'39269090',cfop:'5102',origem:'0',csosn:'102',unidadeFiscal:'UN',gtinFiscal:'SEM GTIN',pisCst:'49',cofinsCst:'49'}])
 assert.ok(csv.includes("'=HYPERLINK"))
 assert.ok(csv.includes('NCM pendente'))
 assert.ok(!csv.includes('Completo'))
})
test('consulta somente host oficial restrito e rejeita URL ou município inválido',()=>{
 assert.equal(urlConvenioNfse('3550308').hostname,'sefin.producaorestrita.nfse.gov.br')
 assert.match(urlConvenioNfse('3550308').pathname,/3550308\/convenio$/)
 assert.throws(()=>urlConvenioNfse('../abc'))
})
