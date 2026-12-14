import type { Context } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { registerCheckMailTool } from './tool.ts'
import { checkMail } from './imap.ts'
import { attachReminder } from './lifecycle.ts'
import { cleanupTasks, ensureTask, type ScheduleServiceLike } from './schedule-tasks.ts'

export const name = 'mail-163-reminder'
export const inject = ['tools', 'schedule']

export interface Config {
  readonly email: string
  readonly authCode: string
  readonly intervalSeconds: number
  readonly enabled: boolean
  readonly targetSessionId?: string
}

export const Config: Schema<Config> = Schema.object({
  email: Schema.string().required().description('163 mailbox address used as IMAP login user.'),
  authCode: Schema.string().required().description('163 IMAP authorization code (not the login password).'),
  intervalSeconds: Schema.number().default(3600).description('Check interval in seconds; minimum 60.'),
  enabled: Schema.boolean().default(false).description('Enable the recurring check task.'),
  targetSessionId: Schema.string().description('Existing session id to deliver to; omit to let schedule create one.'),
})

interface HostContext extends Context {
  schedule: ScheduleServiceLike
  tools: Parameters<typeof registerCheckMailTool>[0]
  logger?: { error?: (message: string) => void }
}

export function apply(ctx: Context, config: Config): void {
  const host = ctx as HostContext
  // One Host process, one mailbox, one schedule title. A second process does not share UID memory.
  attachReminder(
    { schedule: host.schedule, effect: (run) => { host.effect(run) }, logger: host.logger },
    config,
    (cfg, remindedUids) => { registerCheckMailTool(host.tools, cfg, remindedUids) },
  )
}

// Re-export for callers that want to drive a one-off check outside the schedule.
export { checkMail }
export { redact } from './redact.ts'
export { cleanupTasks, ensureTask, TASK_PREFIX, TASK_TITLE } from './schedule-tasks.ts'
