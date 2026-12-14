/**
 * Isolated mailbox double. No network and no real authorization code.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const { checkMail } = await import(pathToFileURL(path.join(root, '../src/imap.ts')).href)

const cfg = { email: 'person@example.com', authCode: 'fixture-auth-code' }

function mailbox(messages, options = {}) {
  const released = []
  let loggedOut = false
  return {
    released,
    loggedOut: () => loggedOut,
    async connect() {
      if (options.connectError) throw options.connectError
    },
    async getMailboxLock() {
      return { release() { released.push('INBOX') } }
    },
    async search() {
      return messages.map((_, index) => index + 1)
    },
    async fetchOne(seq) {
      return messages[seq - 1]
    },
    async logout() {
      loggedOut = true
    },
  }
}

function openWith(client) {
  return () => client
}

test('fake IMAP: unseen mail is reported once, then deduped', async () => {
  const messages = [{
    uid: 11,
    envelope: { from: [{ address: 'a@example.com' }], subject: 'Hello', date: '2026-01-02T00:00:00.000Z' },
  }]
  const client = mailbox(messages)
  const reminded = new Set()
  const first = await checkMail(cfg, reminded, openWith(client))
  assert.equal(first.status, 'ok')
  assert.equal(first.newCount, 1)
  assert.equal(first.mails[0].subject, 'Hello')
  assert.equal(reminded.has('11'), true)
  const second = await checkMail(cfg, reminded, openWith(mailbox(messages)))
  assert.deepEqual(second, { status: 'no_new' })
  assert.deepEqual(client.released, ['INBOX'])
})

test('fake IMAP: empty mailbox is no_new', async () => {
  const result = await checkMail(cfg, new Set(), openWith(mailbox([])))
  assert.deepEqual(result, { status: 'no_new' })
})

test('fake IMAP: authentication failure is redacted and the client logs out', async () => {
  const client = mailbox([], { connectError: new Error(`AUTHENTICATIONFAILED ${cfg.authCode}`) })
  const result = await checkMail(cfg, new Set(), openWith(client))
  assert.equal(result.status, 'error')
  assert.match(result.message, /IMAP authentication failed/)
  assert.equal(result.message.includes(cfg.authCode), false)
  assert.equal(client.loggedOut(), true)
})

test('fake IMAP: network failure then a later check recovers', async () => {
  const reminded = new Set()
  const down = mailbox([], { connectError: new Error('connect ECONNREFUSED 127.0.0.1:993') })
  const failed = await checkMail(cfg, reminded, openWith(down))
  assert.equal(failed.status, 'error')
  assert.match(failed.message, /ECONNREFUSED/)
  assert.equal(failed.message.includes(cfg.authCode), false)
  const recovered = await checkMail(cfg, reminded, openWith(mailbox([{
    uid: 3,
    envelope: { from: [{ address: 'b@example.com' }], subject: 'Back', date: '2026-02-02T00:00:00.000Z' },
  }])))
  assert.equal(recovered.status, 'ok')
  assert.equal(recovered.newCount, 1)
  assert.equal(recovered.mails[0].subject, 'Back')
})
