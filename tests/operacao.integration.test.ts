import {beforeAll,afterAll,test,expect,mock} from 'bun:test'
import {PrismaClient} from '@prisma/client'
import {NextRequest} from 'next/server'
import {operacaoPadrao} from '../src/lib/operacao-policy'
import {lerOperacao,exigirAgendaOnline,conflitoOperacional,operacaoRecord} from '../src/lib/operacao'
if(!/^postgresql:\/\/postgres@127\.0\.0\.1:55439\/postgres$/.test(process.env.DATABASE_URL||''))throw Error('Este teste exige exclusivamente o PostgreSQL local isolado na porta 55439.')
const db=new PrismaClient()
let actor:any=null
mock.module('../src/lib/auth-helpers',()=>({getUsuarioLogado:async()=>actor,getClienteLogado:async()=>actor?.cliente??null}))
mock.module('server-only',()=>({}))
const operacao=await import('../src/app/api/operacao/route')
const reserva=await import('../src/app/api/cliente/solicitacoes-agendamento/route')
const pagamento=await import('../src/app/api/cliente/solicitacoes-agendamento/pagamento/route')
const checkout=await import('../src/app/api/pagamento/criar/route')
const pedidos=await import('../src/app/api/admin/pedidos/route')
const analytics=await import('../src/app/api/admin/site-analytics/route')
const id='qa-operacao-'+Date.now()
let clienteId:string,petId:string
const req=(body:unknown,method='POST',origin='http://localhost:3000')=>new NextRequest('http://localhost:3000/api/operacao',{method,headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)})
beforeAll(async()=>{
 const c=await db.cliente.create({data:{nome:'Cliente QA',telefone:'11999999999',email:id+'@example.test',pets:{create:{nome:'Pet QA',especie:'Cachorro',raca:'SRD'}}},include:{pets:true}});clienteId=c.id;petId=c.pets[0].id
})
afterAll(async()=>{await db.managementAudit.deleteMany({where:{actor:id}});await db.agendamento.deleteMany({where:{clienteId}});await db.pet.deleteMany({where:{clienteId}});await db.cliente.delete({where:{id:clienteId}});await db.$disconnect()})
test('configuração ausente suspende reservas e cobrança antes de tocar no gateway',async()=>{
 expect((await lerOperacao()).config.suspenso).toBe(true)
 actor={id,role:'CLIENTE',cliente:{id:clienteId}}
 expect((await reserva.POST(req({}))).status).toBe(409)
 expect((await pagamento.POST(req({id:'inexistente'}))).status).toBe(409)
 expect(await db.bookingRequest.count()).toBe(0)
 expect(await db.venda.count()).toBe(0)
})
test('checkout genérico também recusa cobrança de comanda pelo cliente durante suspensão',async()=>{
 actor={id,role:'CLIENTE',cliente:{id:clienteId,email:id+'@example.test'}}
 const processo=await db.processo.create({data:{petId,servico:'Banho QA',valorServico:100}})
 const venda=await db.venda.create({data:{clienteId,comandaProcessoId:processo.id,total:100,status:'pendente',canal:'site'}})
 try{const r=await checkout.POST(req({vendaId:venda.id,metodo:'pix'}));expect(r.status).toBe(409);expect((await db.venda.findUnique({where:{id:venda.id}}))?.mercadoPagoId).toBeNull()}
 finally{await db.venda.delete({where:{id:venda.id}});await db.processo.delete({where:{id:processo.id}})}
})
test('cliente, funcionário e contador não alteram operação',async()=>{
 for(const role of ['CLIENTE','KANBAN','CONTADOR']){actor={id,role};expect((await operacao.PUT(req({config:operacaoPadrao,version:null},'PUT'))).status).toBe(403)}
})
test('administrador exige mesma origem e autorização expressa para reativar',async()=>{
 actor={id,role:'ADMIN'}
 expect((await operacao.PUT(req({config:operacaoPadrao,version:null},'PUT','https://attacker.example'))).status).toBe(403)
 expect((await operacao.PUT(req({config:{...operacaoPadrao,suspenso:false},version:null},'PUT'))).status).toBe(409)
})
test('salva com auditoria e rejeita edição de versão antiga',async()=>{
 actor={id,role:'ADMIN'}
 const r=await operacao.PUT(req({config:{...operacaoPadrao,limiteDiario:1,limiteSimultaneo:1},version:null},'PUT'));expect(r.status).toBe(200)
 const j=await r.json();expect(j.version).toBeTruthy()
 expect((await operacao.PUT(req({config:operacaoPadrao,version:null},'PUT'))).status).toBe(409)
 expect((await db.managementAudit.findUnique({where:{id:j.version}}))?.actor).toBe(id)
})
test('suspensão continua ativa mesmo com previsão no passado',async()=>{
 const previous=await lerOperacao();actor={id,role:'ADMIN'}
 expect((await operacao.PUT(req({config:{...previous.config,retorno:'2020-01-01T00:00:00Z'},version:previous.version},'PUT'))).status).toBe(200)
 await expect(exigirAgendaOnline()).rejects.toThrow('temporariamente indisponíveis')
})
test('20 reservas concorrentes disputam uma única vaga sem ultrapassar capacidade',async()=>{
 const inicio=new Date('2027-02-01T10:00:00-03:00'),fim=new Date(+inicio+3600000)
 const results=await Promise.allSettled(Array.from({length:20},()=>db.$transaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('matilha-agenda-reservas'))`
  if(await conflitoOperacional(tx,inicio,fim))return false
  await tx.agendamento.create({data:{clienteId,petId,servico:'Banho QA',dataHora:inicio,duracaoMinutos:60}})
  return true
 },{isolationLevel:'Serializable',maxWait:30000,timeout:30000})))
 expect(results.filter(r=>r.status==='fulfilled'&&r.value===true)).toHaveLength(1)
 expect(await db.agendamento.count({where:{clienteId}})).toBe(1)
 // Administrador pode reservar internamente enquanto o portal está suspenso.
 expect((await lerOperacao()).config.suspenso).toBe(true)
})
test('consulta pública oculta limites internos, motivos e versão',async()=>{
 actor=null;const data=await (await operacao.GET()).json();expect(data.version).toBeUndefined();expect(data.config.limiteDiario).toBeUndefined();expect(data.config.motivo).toBeUndefined();expect(data.config.suspenso).toBe(true)
})
test('analytics exige administrador e não transforma ausência de visitas em zero',async()=>{
 actor={id,role:'CLIENTE'};expect((await analytics.GET(new NextRequest('http://localhost:3000/api/admin/site-analytics'))).status).toBe(403)
 actor={id,role:'ADMIN'};const r=await analytics.GET(new NextRequest('http://localhost:3000/api/admin/site-analytics?inicio=2026-12-23&fim=2026-12-23'));expect(r.status).toBe(200);const data=await r.json();expect(data.visitantesUnicos).toBeNull();expect(data.visitasRegistradas).toBeNull();expect(data.diario).toHaveLength(1);expect(data.diario[0].dia).toBe('2026-12-23')
})

test('central de pedidos pagina e filtra sem duplicar a personalização do agendamento',async()=>{
 const b=await db.bookingRequest.create({data:{clienteId,petKey:petId,petName:'Pet QA',service:'Banho',desiredAt:new Date('2027-02-03T12:00:00Z'),gravataNome:'QA',servicoPrecoCentavos:10000,gravataPrecoCentavos:500}})
 const g=await db.portalGiftRequest.create({data:{clienteId,recipientName:'QA',amountCents:5000}})
 try{
  actor={id,role:'CLIENTE'};expect((await pedidos.GET(new NextRequest('http://localhost:3000/api/admin/pedidos'))).status).toBe(403)
  actor={id,role:'ADMIN'};const r=await pedidos.GET(new NextRequest('http://localhost:3000/api/admin/pedidos?categoria=personalizacao'));expect(r.status).toBe(200);const j=await r.json();expect(j.items).toHaveLength(1);expect(j.items[0].id).toBe(b.id);expect(j.items[0].valorCentavos).toBe(10500)
  const all=await (await pedidos.GET(new NextRequest('http://localhost:3000/api/admin/pedidos'))).json();expect(all.items).toHaveLength(2)
 }finally{await db.bookingRequest.delete({where:{id:b.id}});await db.portalGiftRequest.delete({where:{id:g.id}})}
})
