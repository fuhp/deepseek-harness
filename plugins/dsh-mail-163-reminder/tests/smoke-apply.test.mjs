/**
 * Host-light smoke for ensure (short interval) and disabled cleanup without a full dsh install.
 * Complements unit tests; does not replace `dsh plugin add` / IMAP acceptance.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const { ensureTask, cleanupTasks, TASK_TITLE, TASK_PREFIX } = await import(
  pathToFileURL(path.join(root, '../src/schedule-tasks.ts')).href,
)

function makeSchedule(seed = []) {
  const tasks = seed.map((t) => ({ ...t }))
  const created = []
  const deleted = []
  return {
    tasks,
    created,
    deleted,
    async catalog() {
      return tasks.map((t) => ({ ...t }))
    },
    async create(request) {
      created.push(request)
      const entry = { id: `new-${created.length}`, title: request.title, status: 'active' }
      tasks.push(entry)
      return entry
    },
    async edit(request) {
      deleted.push(request.id)
      const idx = tasks.findIndex((t) => t.id === request.id)
      if (idx >= 0) tasks.splice(idx, 1)
    },
  }
}

test('smoke: short interval ensure creates every=60 task', async () => {
  const schedule = makeSchedule([])
  await ensureTask(schedule, { intervalSeconds: 60 })
  assert.equal(schedule.created.length, 1)
  assert.equal(schedule.created[0].timing.every_seconds, 60)
  assert.equal(schedule.created[0].title, TASK_TITLE)
})

test('smoke: disabled cleanup removes leftover prefix tasks', async () => {
  const schedule = makeSchedule([
    { id: 'keep', title: 'unrelated', status: 'active' },
    { id: 'mail', title: TASK_TITLE, status: 'active' },
    { id: 'mail-old', title: `${TASK_PREFIX}legacy`, status: 'paused' },
  ])
  await cleanupTasks(schedule)
  assert.deepEqual(schedule.deleted.sort(), ['mail', 'mail-old'])
  assert.equal(schedule.tasks.length, 1)
  assert.equal(schedule.tasks[0].id, 'keep')
})
