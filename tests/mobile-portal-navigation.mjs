import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const base=process.env.UI_BASE_URL||'http://127.0.0.1:3104'
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH||'/usr/bin/chromium',args:['--no-sandbox']})
try {
 const page=await browser.newPage({reducedMotion:'reduce'})
 const customer={id:'fixture',nome:'Raphael Freitas',email:'fixture@example.test',telefone:'11999999999'}
 await page.route('**/api/**',route=>{
  const path=new URL(route.request().url()).pathname
  const body=path==='/api/auth/me'?{autenticado:true,user:{...customer,role:'CLIENTE',clienteId:customer.id},cliente:customer}:path==='/api/cliente/portal'?{articles:[],favorites:[]}:path==='/api/cliente/dashboard'?{cliente:customer,stats:{totalPets:0,totalAgendamentos:0,totalCompras:0,totalGasto:0,processosAtivos:0},pets:[],proximosAgendamentos:[],ultimasCompras:[],produtosDestaque:[]}:path.includes('blog')?{articles:[],favorites:[]}: []
  return route.fulfill({json:body})
 })
 for(const width of [320,375,390,430,768,1440]){
  await page.setViewportSize({width,height:844})
  await page.goto(base+'/#blog')
  await page.getByRole('heading',{name:'Dicas da Matilha',exact:true}).waitFor()
  const nav=page.getByRole('navigation',{name:'Navegação do cliente'})
  await nav.waitFor({state:'visible'})
  const buttons=nav.locator('.portal-tabs-inner > button:visible')
  assert.equal(await buttons.count(),width<768?5:7)
  const boxes=await buttons.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top))
  assert.ok(boxes.every(y=>Math.abs(y-boxes[0])<2),'navigation must remain on one row')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow')
  if(width<768){
   await nav.getByRole('button',{name:'Mais',exact:true}).click()
   await nav.getByRole('button',{name:'Blog',exact:true}).waitFor()
   await nav.getByRole('button',{name:'Blog',exact:true}).click()
   assert.equal(await nav.getByRole('button',{name:'Mais',exact:true}).getAttribute('aria-expanded'),'false')
  }
  console.log('PASS '+width+'px')
 }
}finally{await browser.close()}
