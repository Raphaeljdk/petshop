import assert from 'node:assert/strict'
import { randomBytes, createHash, X509Certificate } from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import https from 'node:https'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import { PDFDocument } from 'pdf-lib'

if (
  !/^postgresql:\/\/(?:[^@/]+@)?(?:localhost|127\.0\.0\.1)(?::\d+)?\/matilha_auth_test(?:\?|$)/.test(
    process.env.DATABASE_URL || '',
  ) ||
  !process.env.PLAYWRIGHT_MODULE
)
  throw Error('Use o banco local descartável matilha_auth_test e Playwright.')
const db = new PrismaClient(),
  engine = process.env.PORTAL_BROWSER || 'chromium'
const driver = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href)
// O teste reproduz o transporte HTTPS exigido pelo cookie Secure em todos os navegadores.
const backend = 'http://127.0.0.1:3158',
  base = 'https://localhost:3159'
const certDir = mkdtempSync(resolve(tmpdir(), 'matilha-test-tls-'))
execFileSync(
  'openssl',
  [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-days',
    '1',
    '-subj',
    '/CN=localhost',
    '-addext',
    'subjectAltName=DNS:localhost,IP:127.0.0.1',
    '-keyout',
    certDir + '/key',
    '-out',
    certDir + '/cert',
  ],
  { stdio: 'ignore' },
)
const args = JSON.parse(process.env.PLAYWRIGHT_LAUNCH_ARGS || '[]')
if (engine === 'chromium') {
  const spki = new X509Certificate(
    readFileSync(certDir + '/cert'),
  ).publicKey.export({ type: 'spki', format: 'der' })
  args.push(
    '--ignore-certificate-errors-spki-list=' +
      createHash('sha256').update(spki).digest('base64'),
  )
}
const browser = await driver[engine].launch({
  channel: process.env.PORTAL_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
  args,
})
const proxy = https.createServer(
  {
    key: readFileSync(certDir + '/key'),
    cert: readFileSync(certDir + '/cert'),
  },
  (req, res) => {
    const upstream = http.request(
      backend + req.url,
      {
        method: req.method,
        headers: { ...req.headers, 'x-forwarded-proto': 'https' },
      },
      (response) => {
        res.writeHead(response.statusCode, response.headers)
        response.pipe(res)
      },
    )
    upstream.on('error', () => {
      res.writeHead(502)
      res.end()
    })
    req.pipe(upstream)
  },
)
await new Promise((resolve) => proxy.listen(3159, 'localhost', resolve))
const server = spawn(
  process.execPath,
  [resolve('.next/standalone/server.js')],
  {
    env: {
      ...process.env,
      MATILHA_PUBLIC_ORIGIN: base,
      PORT: '3158',
      HOSTNAME: '127.0.0.1',
      NODE_ENV: 'production',
    },
    stdio: 'ignore',
  },
)
const clients = [],
  suffix = randomBytes(10).toString('hex'),
  password = randomBytes(24).toString('base64url')
try {
  for (let i = 0; i < 140; i++) {
    try {
      if ((await fetch(backend + '/api/auth/me')).ok) break
    } catch {}
    await new Promise((r) => setTimeout(r, 200))
  }
  for (const n of [1, 2]) {
    const email = 'portal-' + suffix + n + '@example.test'
    clients.push(
      await db.cliente.create({
        data: {
          nome: 'Tutor de teste ' + n,
          email,
          telefone: '11900000000',
          user: {
            create: {
              nome: 'Tutor de teste',
              email,
              senha: await bcrypt.hash(password, 4),
              role: 'CLIENTE',
            },
          },
          pets: {
            create: {
              nome: 'Pet de teste ' + n,
              especie: 'Cão',
              raca: 'Husky Siberiano',
            },
          },
        },
        include: { pets: true },
      }),
    )
  }
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true }),
    page = await ctx.newPage(),
    [key, other] = clients.map((c) => c.pets[0].id),
    file = base + '/api/cliente/carteirinhas/'
  assert.equal((await ctx.request.get(file + key)).status(), 401)
  await page.goto(base + '/carteirinha/' + key)
  await page.waitForURL('**/login?*')
  assert.equal(
    (
      await ctx.request.post(base + '/api/auth/login', {
        data: {
          role: 'CLIENTE',
          identificador: clients[0].email,
          senha: password,
        },
      })
    ).status(),
    200,
  )
  assert.equal((await ctx.request.get(base + '/api/admin/clube')).status(),403)
  const wallet=await ctx.request.get(base+'/api/cliente/clube')
  assert.equal(wallet.status(),200)
  assert.match(wallet.headers()['cache-control'],/no-store/)
  assert.equal((await wallet.json()).points,0)
  await page.goto(base + '/login?carteirinha=' + key)
  await page.getByRole('heading', { name: 'Pet de teste 1' }).waitFor()
  assert.equal((await ctx.request.get(file + other)).status(), 404)
  assert.equal(
    (await ctx.request.get(base + '/carteirinha/' + other)).status(),
    404,
  )
  const data = {
    petKey: other,
    photo: null,
    size: 'medio',
    birthday: null,
    notes: null,
    details: { allergies: 'Teste de campo' },
  }
  assert.equal(
    (
      await ctx.request.put(base + '/api/cliente/perfil-pet', { data })
    ).status(),
    404,
  )
  assert.equal(
    (
      await ctx.request.put(base + '/api/cliente/perfil-pet', {
        data: { ...data, petKey: key },
      })
    ).status(),
    200,
  )
  const pdf = await ctx.request.get(file + key)
  assert.equal(pdf.status(), 200)
  assert.match(pdf.headers()['cache-control'], /private, no-store/)
  assert.ok((await PDFDocument.load(await pdf.body())).getPageCount() > 0)
  await page.reload()
  await page.getByText('Teste de campo', { exact: true }).waitFor()
  await mkdir('test-results/portal', { recursive: true })
  for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    )
    if (width === 390 || width === 1440)
      await page.screenshot({
        path:
          'test-results/portal/carteirinha-' + width + '-' + engine + '.png',
        fullPage: true,
      })
  }
  // O convite de instalação abre após 3,5 s e torna a carteira inacessível até ser dispensado.
  await page.addLocatorHandler(page.getByRole('dialog', { name: 'Adicionar à tela inicial?' }), async () => {
    await page.getByRole('button', { name: 'Agora não' }).click()
  })
  await page.evaluate(() => sessionStorage.setItem('matilha:install:seen:v1', '1'))
  await page.goto(base + '/#inicio')
  const walletPanel=page.getByRole('region',{name:'Minha carteira Matilha'})
  await walletPanel.getByText('0 pontos',{exact:true}).waitFor()
  await walletPanel.getByRole('button',{name:'Atualizar carteira'}).click()
  await walletPanel.getByRole('button',{name:'Atualizar carteira'}).waitFor()
  for(const width of [320,375,390,430,768,1024,1440,1920]){
    await page.setViewportSize({width,height:900})
    assert.ok(await walletPanel.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    if(width===390||width===1440)await walletPanel.screenshot({path:'test-results/portal/carteira-'+width+'-'+engine+'.png'})
  }
  await page.goto(base+'/carteirinha/'+key)
  if (engine === 'chromium') {
    await page.waitForFunction(
      async () =>
        Boolean((await navigator.serviceWorker.getRegistration())?.active),
      null,
      { timeout: 20000 },
    )
    await page.reload()
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await ctx.setOffline(true)
    await page.goto(base + '/carteirinha/' + key)
    await page
      .getByRole('heading', { name: 'Você está sem conexão.' })
      .waitFor()
    assert.deepEqual(
      await page.evaluate(async () => {
        const c = await caches.open('matilha-offline-v1')
        return (await c.keys()).map((r) => new URL(r.url).pathname)
      }),
      ['/sem-conexao.html'],
    )
  }
  console.log(
    'PASS ' +
      engine +
      ' · dois tutores, PDF, perfil, oito resoluções' +
      (engine === 'chromium' ? ', cache offline' : ''),
  )
} finally {
  await browser.close()
  server.kill()
  proxy.closeAllConnections()
  proxy.close()
  rmSync(certDir, { recursive: true, force: true })
  for (const c of clients) {
    await db.user.deleteMany({ where: { clienteId: c.id } })
    await db.cliente.delete({ where: { id: c.id } })
  }
  await db.$disconnect()
}
