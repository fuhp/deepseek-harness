import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))

async function loadRedact() {
  const srcPath = path.join(root, '../src/redact.ts')
  try {
    return (await import(pathToFileURL(srcPath).href)).redact
  } catch {
    const source = readFileSync(srcPath, 'utf8')
    const js = source
      .replace(/^import .+$/gm, '')
      .replace(/: unknown/g, '')
      .replace(/: readonly string\[\]/g, '')
      .replace(/: string/g, '')
    const mod = { exports: {} }
    // eslint-disable-next-line no-new-func
    const fn = new Function('exports', `${js}\n;exports.redact = redact;`)
    fn(mod.exports)
    return mod.exports.redact
  }
}

test('redact strips secrets and normalizes auth failures', async () => {
  const redact = await loadRedact()
  const authOut = redact(new Error('AUTHENTICATIONFAILED for secret-code-xyz user@163.com'), [
    'secret-code-xyz',
    'user@163.com',
  ])
  assert.equal(authOut.includes('secret-code-xyz'), false)
  assert.equal(authOut.includes('user@163.com'), false)
  assert.match(authOut, /IMAP authentication failed/)

  const plain = redact(new Error('timeout talking to secret-code-xyz as user@163.com'), [
    'secret-code-xyz',
    'user@163.com',
  ])
  assert.equal(plain.includes('secret-code-xyz'), false)
  assert.equal(plain.includes('user@163.com'), false)
  assert.match(plain, /\*\*\*/)
})

test('disabled apply path is present in built bundle', () => {
  const lib = readFileSync(path.join(root, '../lib/index.js'), 'utf8')
  assert.match(lib, /failed to cleanup schedule tasks while disabled/)
  const pkg = JSON.parse(readFileSync(path.join(root, '../package.json'), 'utf8'))
  assert.match(pkg.engines.dsh, /0\.3\.0/)
})
