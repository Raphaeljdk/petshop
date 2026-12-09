import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bloqueioCancelamentoReserva} from '../src/lib/booking-cancelamento.ts'
test('reserva sem pagamento ou cobrança apenas criada pode cancelar',()=>{
 assert.equal(bloqueioCancelamentoReserva(null),null)
 assert.equal(bloqueioCancelamentoReserva({status:'pendente'}),null)
 assert.equal(bloqueioCancelamentoReserva({status:'cancelada',mercadoPagoStatus:'rejected',mercadoPagoId:'ORD-1'}),null)
})
test('pagamento confirmado exige conciliação',()=>{
 for(const v of [{status:'concluida'},{status:'pendente',mercadoPagoStatus:'approved'},{status:'pendente',posPagamentoId:'pos'},{status:'pendente',creditoPresenteCentavos:100}])assert.equal(bloqueioCancelamentoReserva(v),'RESERVA_PAGA')
})
test('cobrança externa em curso não pode receber depois de liberar agenda',()=>{
 assert.equal(bloqueioCancelamentoReserva({status:'pendente',mercadoPagoId:'ORD-1',mercadoPagoStatus:'pending'}),'PAGAMENTO_EM_CONCILIACAO')
 assert.equal(bloqueioCancelamentoReserva({status:'pendente',pagamentoOnlineIniciadoEm:new Date()}),'PAGAMENTO_EM_CONCILIACAO')
})
