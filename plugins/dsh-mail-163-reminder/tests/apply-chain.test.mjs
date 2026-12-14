/**
 * apply() delegates to attachReminder. This drives that function plus checkMail
 * through a fake mailbox, which is the tool result the registered tool returns.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const pluginRoot = path.join(root, '..')
const { attachReminder } = await import(pathToFileURL(path.join(pluginRoot, 'src/lifecycle.ts')).href)
const { checkMail } = await import(pathToFileURL(path.join(pluginRoot, 'src/imap.ts')).href)
const { TASK_TITLE, TASK_PREFIX } = await import(pathToFileURL(path.join(pluginRoot, 'src/schedule-tasks.ts')).href)

const cfg = { email: 'person@example.com', authCode: 'fixture-auth-code' }

function scheduleOf(seed = []) {
  const tasks = seed.map((task) => ({ ...task }))
  return {
    tasks,
    async catalog() {
      return tasks.map((task) => ({ ...task }))
    },
    async create(request) {
      const entry = { id: `id-${tasks.length + 1}`, title: request.title, status: 'active', request }
      tasks.push(entry)
      return entry
    },
    async edit(request) {
      const index = tasks.findIndex((task) => task.id === request.id)
      if (index >= 0) tasks.splice(index, 1)
    },
  }
}

function hostFor(schedule) {
  const disposers = []
  const errors = []
  return {
    disposers,
    errors,
    schedule,
    effect(run) {
      const dispose = run()
      if (typeof dispose === 'function') disposers.push(dispose)
    },
    logger: { error(message) { errors.push(message) } },
  }
}

test('apply source delegates enable, tool registration, and cold-start cleanup', () => {
  const source = readFileSync(path.join(pluginRoot, 'src/index.ts'), 'utf8')
  assert.match(source, /attachReminder\(/)
  assert.match(source, /registerCheckMailTool\(/)
})

test('disabled apply deletes a leftover prefix task and does not register the tool', async () => {
  const schedule = scheduleOf([
    { id: 'mail', title: TASK_TITLE, status: 'active' },
    { id: 'keep', title: 'other', status: 'active' },
  ])
  let registered = 0
  attachReminder(hostFor(schedule), {
    ...cfg, intervalSeconds: 60, enabled: false, targetSessionId: 'session-existing',
  }, () => { registered += 1 })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(registered, 0)
  assert.deepEqual(schedule.tasks.map((task) => task.id), ['keep'])
})

test('enabled apply stores one task, the tool reports mail once, and dispose deletes the task', async () => {
  const schedule = scheduleOf([])
  const reminded = { current: undefined }
  const messages = [{
    uid: 21,
    envelope: { from: [{ address: 'a@example.com' }], subject: 'New', date: '2026-03-03T00:00:00.000Z' },
  }]
  const open = () => ({
    async connect() {},
    async getMailboxLock() { return { release() {} } },
    async search() { return [1] },
    async fetchOne() { return messages[0] },
    async logout() {},
  })
  const host = hostFor(schedule)
  attachReminder(host, {
    ...cfg, intervalSeconds: 60, enabled: true, targetSessionId: 'session-existing',
  }, (mailCfg, uids) => {
    reminded.current = async () => JSON.stringify(await checkMail(mailCfg, uids, open))
  })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(schedule.tasks.length, 1)
  assert.equal(schedule.tasks[0].title, TASK_TITLE)
  assert.equal(schedule.tasks[0].request.target.kind, 'session')
  assert.equal(schedule.tasks[0].request.target.sessionId, 'session-existing')
  assert.equal(schedule.tasks[0].request.timing.every_seconds, 60)
  const first = JSON.parse(await reminded.current())
  assert.equal(first.status, 'ok')
  assert.equal(first.newCount, 1)
  assert.equal(first.mails[0].uid, '21')
  const second = JSON.parse(await reminded.current())
  assert.deepEqual(second, { status: 'no_new' })
  await host.disposers[0]()
  assert.equal(schedule.tasks.some((task) => task.title.startsWith(TASK_PREFIX)), false)
  assert.equal(host.errors.length, 0)
})
