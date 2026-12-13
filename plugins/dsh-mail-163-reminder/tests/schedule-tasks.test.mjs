import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const modUrl = pathToFileURL(path.join(root, '../src/schedule-tasks.ts')).href

const { ensureTask, cleanupTasks, TASK_PREFIX, TASK_TITLE } = await import(modUrl)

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
      const entry = {
        id: `new-${created.length}`,
        title: request.title,
        status: 'active',
      }
      tasks.push(entry)
      return entry
    },
    async edit(request) {
      if (request.action !== 'delete') throw new Error(`unexpected action ${request.action}`)
      deleted.push(request.id)
      const idx = tasks.findIndex((t) => t.id === request.id)
      if (idx >= 0) tasks.splice(idx, 1)
    },
  }
}

test('ensureTask skips create when an active title match exists beyond the old list page size', async () => {
  const filler = Array.from({ length: 120 }, (_, i) => ({
    id: `f-${i}`,
    title: `other-${i}`,
    status: 'active',
  }))
  const schedule = makeSchedule([
    ...filler,
    { id: 'mail-1', title: TASK_TITLE, status: 'active' },
  ])
  await ensureTask(schedule, { intervalSeconds: 120 })
  assert.equal(schedule.created.length, 0)
})

test('ensureTask creates when only a paused title match exists', async () => {
  const schedule = makeSchedule([{ id: 'mail-paused', title: TASK_TITLE, status: 'paused' }])
  await ensureTask(schedule, { intervalSeconds: 90, targetSessionId: 'sess-1' })
  assert.equal(schedule.created.length, 1)
  assert.equal(schedule.created[0].title, TASK_TITLE)
  assert.equal(schedule.created[0].timing.every_seconds, 90)
  assert.deepEqual(schedule.created[0].target, { kind: 'session', sessionId: 'sess-1' })
})

test('ensureTask clamps interval to 60', async () => {
  const schedule = makeSchedule([])
  await ensureTask(schedule, { intervalSeconds: 10 })
  assert.equal(schedule.created[0].timing.every_seconds, 60)
})

test('cleanupTasks deletes every prefix task across a catalog larger than list default page', async () => {
  const filler = Array.from({ length: 110 }, (_, i) => ({
    id: `f-${i}`,
    title: `other-${i}`,
    status: 'active',
  }))
  const schedule = makeSchedule([
    ...filler,
    { id: 'mail-a', title: `${TASK_PREFIX}a`, status: 'ended' },
    { id: 'mail-b', title: TASK_TITLE, status: 'active' },
  ])
  await cleanupTasks(schedule)
  assert.deepEqual(schedule.deleted.sort(), ['mail-a', 'mail-b'])
  assert.equal(schedule.tasks.some((t) => t.title.startsWith(TASK_PREFIX)), false)
})
