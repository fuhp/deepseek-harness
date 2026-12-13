/** Title prefix for every schedule task owned by this plugin. */
export const TASK_PREFIX = 'dsh-mail-163-reminder:'

/** Exact title of the single recurring check task. */
export const TASK_TITLE = `${TASK_PREFIX}163 邮件新邮件提醒`

const CHECK_PROMPT =
  '调用 check_163_mail 工具检查我的 163 邮箱新邮件。有新邮件则报告数量、发件人、主题；无新邮件则简短说明无新邮件；失败则报告失败原因。'

const MIN_INTERVAL = 60

/** Minimal catalog entry fields used by ensure/cleanup. */
export interface ScheduleCatalogEntryLike {
  readonly id: string
  readonly title: string
  readonly status: 'active' | 'paused' | 'ended'
}

/** Schedule surface needed by this plugin (Host `catalog` is unpaged). */
export interface ScheduleServiceLike {
  catalog(): Promise<ScheduleCatalogEntryLike[]>
  create(request: {
    title: string
    prompt: string
    timing: { kind: 'every'; every_seconds: number }
    target?: { kind: 'session'; sessionId: string } | { kind: 'new_once' }
  }): Promise<ScheduleCatalogEntryLike>
  edit(request: { id: string; action: 'delete' }): Promise<unknown>
}

export interface EnsureTaskConfig {
  readonly intervalSeconds: number
  readonly targetSessionId?: string
}

/**
 * Idempotently ensure the recurring check task exists.
 * Uses `catalog()` so the lookup is not truncated by `list` pagination.
 * @param schedule - Host schedule service.
 * @param cfg - Interval and optional target session.
 */
export async function ensureTask(schedule: ScheduleServiceLike, cfg: EnsureTaskConfig): Promise<void> {
  const entries = await schedule.catalog()
  const existing = entries.find((t) => t.status === 'active' && t.title === TASK_TITLE)
  if (existing) return
  const everySeconds = Math.max(MIN_INTERVAL, Math.trunc(cfg.intervalSeconds))
  await schedule.create({
    title: TASK_TITLE,
    prompt: CHECK_PROMPT,
    timing: { kind: 'every', every_seconds: everySeconds },
    target: cfg.targetSessionId ? { kind: 'session', sessionId: cfg.targetSessionId } : { kind: 'new_once' },
  })
}

/**
 * Delete every task whose title carries this plugin's prefix.
 * Uses `catalog()` so cleanup is not truncated by `list` pagination.
 * @param schedule - Host schedule service.
 */
export async function cleanupTasks(schedule: ScheduleServiceLike): Promise<void> {
  const entries = await schedule.catalog()
  for (const t of entries.filter((i) => i.title.startsWith(TASK_PREFIX))) {
    await schedule.edit({ id: t.id, action: 'delete' }).catch((error: unknown) => {
      // Best-effort delete; continue remaining prefix tasks.
      void error
    })
  }
}
