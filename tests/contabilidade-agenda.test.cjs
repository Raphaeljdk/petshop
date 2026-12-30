/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS tests use Node's require to load fixtures and mocks. */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const {NextRequest} = require('next/server')
function load(file,user,db) {
 const mockedModule={exports:{}}
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 vm.runInThisContext('(function(require,module,exports){'+code+'\n})')((id)=>{
  if(id==='@/lib/db')return {db}
  if(id==='@/lib/auth-cookies')return {getUsuarioLogado:async()=>user}
  if(id==='@/lib/auth-http')return {assertSameOrigin:()=>{}}
  if(id==='@/lib/booking-cancelamento')return load('src/lib/booking-cancelamento.ts',user,db)
  if(id.startsWith('@/'))return {}
  return require(id)
 },mockedModule,mockedModule.exports)
 return mockedModule.exports
}
const accounting='src/app/api/admin/contabilidade/route.ts'
const agenda='src/app/api/agendamentos/[id]/route.ts'
const req=(q='')=>new NextRequest('https://example.test/api/admin/contabilidade?'+q)
test('contador: bloqueia anônimos, clientes e operadores antes do banco',async()=>{
 for(const [user,status] of [[null,401],[{role:'CLIENTE'},403],[{role:'KANBAN'},403]]){
  assert.equal((await load(accounting,user,{}).GET(req())).status,status)
 }
})
test('contador: mês de dezembro usa intervalo correto, sem alterar dados',async()=>{
 let where
 const db={venda:{count:async a=>{where=a.where;return 0},findMany:async()=>[],groupBy:async()=>[]},notaFiscal:{findMany:async()=>[]}}
 const r=await load(accounting,{role:'CONTADOR'},db).GET(req('mes=2026-12'))
 assert.equal(r.status,200);assert.equal(where.createdAt.gte.toISOString(),'2026-12-01T03:00:00.000Z');assert.equal(where.createdAt.lt.toISOString(),'2027-01-01T03:00:00.000Z')
 assert.equal((await r.json()).total,0)
})
test('contador: rejeita competência inválida e XML não autorizado',async()=>{
 const r=load(accounting,{role:'CONTADOR'},{notaFiscal:{findUnique:async()=>({status:'rascunho',xmlAutorizado:'<xml/>'})}})
 assert.equal((await r.GET(req('mes=2026-13'))).status,400)
 assert.equal((await r.GET(req('xml=id'))).status,404)
})
test('contador: XML autorizado é baixável, sem cache',async()=>{
 const r=await load(accounting,{role:'CONTADOR'},{notaFiscal:{findUnique:async()=>({status:'autorizada',xmlAutorizado:'<xml/>',chaveAcesso:'123'})}}).GET(req('xml=id'))
 assert.equal(r.status,200);assert.match(r.headers.get('content-disposition'),/attachment/);assert.equal(await r.text(),'<xml/>')
})
function agendaDb(booking,processo=null,status='agendado'){
 const writes=[]
 const tx={$executeRaw:async()=>{},agendamento:{findUnique:async()=>({status}),update:async a=>writes.push(['agenda',a.data.status])},bookingRequest:{findUnique:async()=>booking,update:async a=>writes.push(['booking',a.data.status])},venda:{findUnique:async()=>({status:'concluida',mercadoPagoStatus:'approved',_count:{itens:0}})},processo:{findUnique:async()=>processo,findMany:async()=>processo?[processo]:[]},agendaEvento:{create:async a=>writes.push(['event',a.data.acao])}}
 return {writes,db:{...tx,$transaction:async f=>f(tx)}}
}
async function excluir(h,user={role:'ADMIN',id:'admin'}){
 return load(agenda,user,h.db).DELETE(new NextRequest('https://example.test/api/agendamentos/a',{method:'DELETE'}),{params:Promise.resolve({id:'a'})})
}
test('agenda: cancela reserva sem pagamento, libera horário e preserva evento',async()=>{
 const h=agendaDb({id:'b',pagamentoVendaId:null,processo:null})
 assert.equal((await excluir(h)).status,200);assert.deepEqual(h.writes,[['booking','cancelado'],['agenda','cancelado'],['event','cancelado']])
})
test('agenda: preserva pagamentos, atendimentos e registros concluídos',async()=>{
 for(const h of [agendaDb({id:'b',pagamentoVendaId:'v'}),agendaDb(null,{id:'p'}),agendaDb(null,null,'concluido')]){
  assert.equal((await excluir(h)).status,409);assert.deepEqual(h.writes,[])
 }
})
test('agenda: contador não pode excluir',async()=>{
 const h=agendaDb(null);assert.equal((await excluir(h,{role:'CONTADOR'})).status,403);assert.deepEqual(h.writes,[])
})
