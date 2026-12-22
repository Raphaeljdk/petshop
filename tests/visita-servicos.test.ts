import { test } from 'node:test'
import assert from 'node:assert/strict'
import { combinarServicos, separadorReserva } from '../src/lib/servicos-reserva'
import { podeRemarcarReserva } from '../src/lib/remarcacao-paga'
import { bookingDeposit } from '../src/lib/booking-payment'

const opcoes = ['Banho','Corte de unhas','Tosa higiênica','Escovação de dentes','Tosa comercial'].map((nome,i)=>({
  nome, chave:'item-'+i, precoCentavos:[7500,2000,2000,1500,10500][i], duracaoMinutos:[60,10,10,20,60][i]
}))
const nome = opcoes.map(s=>s.nome).join(separadorReserva)
test('uma visita soma preços e minutos e arredonda o sinal uma única vez',()=>{
  const grupo=combinarServicos(opcoes,nome)
  assert.ok(grupo)
  assert.equal(grupo.precoCentavos,23500)
  assert.equal(grupo.duracaoMinutos,160)
  assert.equal(bookingDeposit(grupo.precoCentavos,'sinal'),11750)
  assert.equal(bookingDeposit(grupo.precoCentavos+500,'sinal'),12000)
  assert.deepEqual(combinarServicos(opcoes,grupo.chave,true),grupo)
  assert.equal(combinarServicos(opcoes,'Banho')?.precoCentavos,7500)
})
test('não cobra itens duplicados, ausentes ou com preço inválido',()=>{
  assert.equal(combinarServicos(opcoes,'Banho · Banho'),null)
  assert.equal(combinarServicos(opcoes,'Banho · Outro'),null)
  assert.equal(combinarServicos(opcoes,'item-0,item-0',true),null)
  assert.equal(combinarServicos([{...opcoes[0],precoCentavos:-1}],'Banho'),null)
})
const venda={clienteId:'a',status:'concluida',mercadoPagoStatus:'approved',total:235}
const pedido={clienteId:'a',petKey:'pet',service:nome,status:'confirmado',sinalCentavos:null,
  servicoPrecoCentavos:23500,gravataPrecoCentavos:0,pagamentoOnlineObrigatorio:true,pagamentoVenda:venda}
const processo={status:'novo',inicioAtendimento:null,fimAtendimento:null,comandaFechadaEm:null,ficha:null}
const visita={clienteId:'a',petId:'pet',servico:nome,status:'confirmado',dataHora:new Date(2000),processo,bookingRequest:pedido}
test('reagenda integral e sinal com comanda ainda não iniciada',()=>{
  assert.equal(podeRemarcarReserva(visita,1000),true)
  assert.equal(podeRemarcarReserva({...visita,processo:null},1000),true)
  assert.equal(podeRemarcarReserva({...visita,bookingRequest:{...pedido,sinalCentavos:11750,pagamentoVenda:{...venda,total:117.5}}},1000),true)
})
test('protege atendimentos iniciados, cancelados, vencidos e vendas divergentes',()=>{
  assert.equal(podeRemarcarReserva(visita,2000),false)
  assert.equal(podeRemarcarReserva({...visita,status:'cancelado'},1000),false)
  assert.equal(podeRemarcarReserva({...visita,processo:{...processo,inicioAtendimento:new Date()}},1000),false)
  assert.equal(podeRemarcarReserva({...visita,processo:{...processo,ficha:{checkinStatus:'aceito',checkinSubmittedAt:null,checkoutFinalizadoAt:null}}},1000),false)
  for (const dados of [{clienteId:'b'},{total:120},{mercadoPagoStatus:'refunded'},{mercadoPagoStatus:'pending'}]) {
    assert.equal(podeRemarcarReserva({...visita,bookingRequest:{...pedido,pagamentoVenda:{...venda,...dados}}},1000),false)
  }
})
