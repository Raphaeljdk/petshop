import { test } from 'node:test'
import assert from 'node:assert/strict'
import { modeloFiscalMercadoria } from '../src/lib/fiscal-modelo-venda'
test('PDV presencial e comanda POS usam 65; site online mantém 55',()=>{
 assert.equal(modeloFiscalMercadoria({canal:'loja'}),'65')
 assert.equal(modeloFiscalMercadoria({canal:'site',comandaProcessoId:'c',posPagamentoId:'p'}),'65')
 assert.equal(modeloFiscalMercadoria({canal:'site',comandaProcessoId:'c'}),'55')
 assert.equal(modeloFiscalMercadoria({canal:'amazon'}),'55')
 assert.equal(modeloFiscalMercadoria({canal:'mercado_livre'}),'55')
 assert.equal(modeloFiscalMercadoria({canal:'outro'}),null)
})
