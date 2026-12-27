import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {PrismaClient} from '@prisma/client'
import jwt from 'jsonwebtoken'
if(process.env.DATABASE_URL!=='postgresql://postgres@127.0.0.1:55439/postgres')throw Error('Use somente o banco local isolado.')
if(!process.env.PLAYWRIGHT_MODULE||!process.env.CHROMIUM_MODULE)throw Error('Informe módulos locais de navegador de teste.')
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href)
const chromiumBinary=(await import(pathToFileURL(process.env.CHROMIUM_MODULE).href)).default
const db=new PrismaClient(),secret='qa-local-only-secret-not-for-production-2026',base='http://127.0.0.1:3199'
const server=spawn(process.execPath,['.next/standalone/server.js'],{env:{...process.env,PORT:'3199',HOSTNAME:'127.0.0.1',NEXTAUTH_SECRET:secret,NODE_ENV:'production'},stdio:'ignore'})
let browser,admin
const pass=s=>console.log('PASS '+s)
try{
 for(let n=0;n<120;n++){try{if((await fetch(base+'/api/operacao')).ok)break}catch{};if(n===119||server.exitCode!==null)throw Error('Servidor não iniciou');await new Promise(r=>setTimeout(r,250))}
 browser=await chromium.launch({headless:true,executablePath:await chromiumBinary.executablePath(),args:chromiumBinary.args})
 await mkdir('qa/evidence',{recursive:true})
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce',locale:'pt-BR'})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto(base+'/',{waitUntil:'networkidle'})
 const notice=page.getByRole('img',{name:/AVISO IMPORTANTE/})
 await notice.waitFor({state:'visible'})
 assert.equal(await page.getByRole('button',{name:'Aviso importante',exact:true}).getAttribute('aria-current'),'true')
 await page.screenshot({path:'qa/evidence/aviso-desktop.png',fullPage:false})
 pass('Aviso como primeiro destaque no desktop')
 await page.setViewportSize({width:390,height:844})
 await page.getByRole('heading',{name:'AVISO IMPORTANTE',exact:true}).waitFor({state:'visible'})
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 await page.screenshot({path:'qa/evidence/aviso-mobile.png',fullPage:false})
 pass('Aviso legível no celular, sem rolagem horizontal')
 admin=await db.user.create({data:{nome:'Admin QA',email:'operacao-ui-'+Date.now()+'@example.test',senha:'not-a-real-login',role:'ADMIN'}})
 const token=jwt.sign({userId:admin.id,email:admin.email,nome:admin.nome,role:'ADMIN'},secret,{algorithm:'HS256',expiresIn:'1h'})
 await page.context().addCookies([{name:'matilha_token',value:token,url:base}])
 await page.setViewportSize({width:1440,height:1000})
 await page.goto(base+'/?qa=admin#operacao',{waitUntil:'networkidle'})
 await page.getByRole('heading',{name:'Operação e disponibilidade',exact:true}).waitFor({state:'visible'})
 const check=page.getByLabel('Suspender agendamentos e cobranças online de atendimentos')
 assert.equal(await check.isChecked(),true)
 await page.getByLabel('Motivo interno').fill('Homologação local — falta de água')
 await page.getByRole('button',{name:'Salvar configuração',exact:true}).click()
 await page.getByText('Configuração salva. Os agendamentos existentes foram preservados.').waitFor({state:'visible'})
 await page.screenshot({path:'qa/evidence/operacao-desktop.png',fullPage:false})
 pass('Administrador salva configuração com suspensão preservada')
 await page.getByRole('button',{name:'Pedidos e Solicitações',exact:true}).click()
 await page.getByRole('heading',{name:'Pedidos e Solicitações',exact:true}).waitFor({state:'visible'})
 await page.getByText('Nenhum pedido encontrado neste filtro.').waitFor({state:'visible'})
 pass('Central de pedidos consulta fonte real no banco de homologação')
 await page.getByRole('button',{name:'Analytics do Site',exact:true}).click()
 await page.getByRole('button',{name:'23/12/2026',exact:true}).click()
 await page.getByText('Sem registros suficientes',{exact:true}).waitFor({state:'visible'})
 await page.screenshot({path:'qa/evidence/analytics-desktop.png',fullPage:false})
 pass('Analytics mostra limite dos dados históricos em vez de inventar acessos')
 assert.deepEqual(errors,[])
 pass('Sem exceções de JavaScript nos fluxos verificados')
}finally{await browser?.close();server.kill('SIGTERM');if(admin){await db.managementAudit.deleteMany({where:{actor:admin.id}});await db.user.delete({where:{id:admin.id}})}await db.$disconnect()}
