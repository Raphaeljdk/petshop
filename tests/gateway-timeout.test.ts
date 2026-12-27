import {afterEach,expect,test} from 'bun:test'
import {criarOrderMercadoPago} from '../src/lib/mercado-pago-orders'
import type {ConfiguracaoPagamento} from '../src/lib/types'
const originalFetch=globalThis.fetch
const originalToken=process.env.MERCADO_PAGO_ACCESS_TOKEN
afterEach(()=>{globalThis.fetch=originalFetch;if(originalToken===undefined)delete process.env.MERCADO_PAGO_ACCESS_TOKEN;else process.env.MERCADO_PAGO_ACCESS_TOKEN=originalToken})
test('timeout mantém resultado desconhecido e chave idempotente para conciliação',async()=>{
 delete process.env.MERCADO_PAGO_ACCESS_TOKEN
 const calls:RequestInit[]=[]
 globalThis.fetch=(async(_url:unknown,init:RequestInit)=>{calls.push(init);throw new DOMException('QA timeout','TimeoutError')}) as unknown as typeof fetch
 const config={mercadoPagoAtivo:true,mercadoPagoAccessToken:'QA_NOT_A_REAL_TOKEN'} as ConfiguracaoPagamento
 const input={vendaId:'qa-sale',total:100,metodo:'pix' as const,payerEmail:'qa@example.test'}
 await expect(criarOrderMercadoPago(input,config)).rejects.toThrow('QA timeout')
 await expect(criarOrderMercadoPago(input,config)).rejects.toThrow('QA timeout')
 expect(calls).toHaveLength(2)
 expect(calls[0].signal).toBeInstanceOf(AbortSignal)
 const first=new Headers(calls[0].headers).get('X-Idempotency-Key')
 expect(first).toBeTruthy()
 expect(new Headers(calls[1].headers).get('X-Idempotency-Key')).toBe(first)
})
