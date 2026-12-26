import {test} from 'node:test'
import assert from 'node:assert/strict'
import {conferirServicosComanda} from '../src/lib/fiscal-servicos-comanda'
test('sinal e saldo não duplicam nem reduzem a prestação; extras agrupados são discriminados',()=>{
 const r=conferirServicosComanda({principal:{nome:'Banho',centavos:10000,quitado:true,vendaIds:['sinal','saldo']},sinalCentavos:5000,sinalPago:true,fechamento:true,extras:[
  {id:'1',chaveServico:'tosa',nome:'Tosa',precoCentavos:2000,status:'realizado',pago:true,vendaId:'grupo'},
  {id:'2',chaveServico:'unhas',nome:'Unhas',precoCentavos:1000,status:'realizado',pago:true,vendaId:'grupo'}
 ]})
 assert.equal(r.totalCentavos,13000);assert.equal(r.sinalRecebidoCentavos,5000);assert.equal(r.linhas.length,3);assert.equal(r.pendencias.length,0);assert.equal(r.emissaoHabilitada,false)
})
test('extras pendentes, gravata e pagamento não confirmado bloqueiam conferência final',()=>{
 const r=conferirServicosComanda({principal:{nome:'Banho',centavos:10000,quitado:false,vendaIds:['sinal']},sinalCentavos:5000,sinalPago:true,fechamento:false,gravataCentavos:500,extras:[
  {id:'1',chaveServico:'tosa',nome:'Tosa',precoCentavos:2000,status:'autorizado',pago:false}
 ]})
 assert.equal(r.totalCentavos,10000);assert.equal(r.pendencias.length,4);assert.equal(r.emissaoHabilitada,false)
})
