import {test} from 'node:test'
import assert from 'node:assert/strict'
import {principalQuitado} from '../src/lib/comanda-pagamento-policy.ts'
const paid=(id,total)=>({id,total,status:'concluida',mercadoPagoStatus:'approved',mercadoPagoId:'ORD-'+id})
test('sinal de 50% não quita e saldo exige outro pagamento',()=>{
 const sinal=paid('sinal',52.50),saldo=paid('saldo',52.50)
 assert.equal(principalQuitado(10500,5250,sinal,null),false)
 assert.equal(principalQuitado(10500,5250,sinal,sinal),false)
 assert.equal(principalQuitado(10500,5250,sinal,saldo),true)
 assert.equal(principalQuitado(10500,5250,sinal,{...saldo,total:52.49}),false)
 assert.equal(principalQuitado(10500,5250,sinal,{...saldo,status:'pendente'}),false)
})
test('legados continuam exigindo integral; centavo ímpar preservado',()=>{
 assert.equal(principalQuitado(10500,null,paid('legado',105),null),true)
 assert.equal(principalQuitado(10501,5251,paid('a',52.51),paid('b',52.50)),true)
})
test('escolha do tutor mantém o integral ou divide o total com a personalização', async () => {
 const {bookingDeposit} = await import('../src/lib/booking-payment.ts')
 assert.equal(bookingDeposit(15500, 'integral'), null)
 assert.equal(bookingDeposit(15500, 'sinal'), 7750)
 assert.equal(bookingDeposit(15501, 'sinal'), 7751)
})
