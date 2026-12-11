import {describe,expect,test} from 'bun:test'
import {gravataPaymentLabel,gravataAtivaWhere,gravataWhere} from '../src/lib/admin-requests'

const booking = {status:'confirmado',clienteId:'c1',sinalCentavos:7750,servicoPrecoCentavos:15000,gravataPrecoCentavos:500,
  pagamentoVenda:{status:'concluida',mercadoPagoStatus:'approved',mercadoPagoId:'real-id',clienteId:'c1',total:155}}

describe('personalizações no painel',()=>{
  test('fila inclui pedidos com foto ou nome e não inclui cancelados ou concluídos',()=>{
    expect(gravataWhere.OR).toEqual([{gravataNome:{not:null}},{gravataFoto:{not:null}}])
    expect(gravataAtivaWhere.status).toEqual({in:['solicitado','confirmado']})
    expect(gravataAtivaWhere.gravataConcluidaEm).toBeNull()
  })
  test('distingue integral, sinal e pagamento pendente',()=>{
    expect(gravataPaymentLabel(booking)).toBe('Pagamento integral confirmado')
    expect(gravataPaymentLabel({...booking,pagamentoVenda:{...booking.pagamentoVenda,total:77.5}})).toContain('Sinal confirmado')
    expect(gravataPaymentLabel({...booking,pagamentoVenda:null})).toContain('não confirmado')
  })
  test('não confunde simulação, outra conta, valor menor ou reserva cancelada com pagamento confirmado',()=>{
    for(const patch of [{mercadoPagoId:'SIM-1'},{clienteId:'c2'},{total:5},{mercadoPagoStatus:'pending'}])
      expect(gravataPaymentLabel({...booking,pagamentoVenda:{...booking.pagamentoVenda,...patch}})).toContain('não confirmado')
    expect(gravataPaymentLabel({...booking,status:'cancelado'})).toContain('cancelado')
  })
})
