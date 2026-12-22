import {expect,test} from 'bun:test'
import {precoDaCompra} from '../src/lib/regras-balcao'

test('cupom sobre o preço cheio, inclusive em carrinho misto',()=>{
  const itens=[{preco:100,precoPromo:80},{preco:40}]
  const soma=(cupom:boolean)=>itens.reduce((s,p)=>s+precoDaCompra(p,cupom),0)
  expect(soma(false)).toBe(120)
  expect(soma(true)*0.9).toBe(126)
  expect(soma(false)).toBe(120)
})
