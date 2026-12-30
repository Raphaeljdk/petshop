/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS tests use Node's require to load fixtures and mocks. */
const assert = require('node:assert/strict')
const test = require('node:test')
const manifest = require('../package.json')
const vercel = require('../vercel.json')

test('automated deploy executes only audited code build, never operational hooks', () => {
  assert.equal(vercel.buildCommand, 'bun run build:code-only')
  assert.deepEqual(manifest.scripts['build:code-only'].split(' && '), [
    'prisma generate --schema=prisma/schema.prisma',
    'next build --webpack',
    'cp -r .next/static .next/standalone/.next/',
    'cp -r public .next/standalone/',
  ])
  assert.equal(manifest.scripts.postinstall, 'prisma generate --schema=prisma/schema.prisma')
})
