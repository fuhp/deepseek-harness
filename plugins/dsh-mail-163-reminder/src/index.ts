import type { Context } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { registerCheckMailTool } from './tool.ts'
import { checkMail, type MailConfig } from './imap.ts'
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

export function apply(ctx: Context, config: Config): void {
  const schedule = (ctx as unknown as { schedule: ScheduleServiceLike }).schedule

  // When disabled, still remove leftover tasks from a previous enabled run
  // (cold start after crash has no dispose path). Feature 997 review P1-1(A).
  if (!config.enabled) {
    ctx.effect(() => {
      void cleanupTasks(schedule).catch((e) => {
        ctx.logger?.error?.(
          `[mail-163-reminder] failed to cleanup schedule tasks while disabled: ${e instanceof Error ? e.message : String(e)}`,
        )
      })
      return () => {}
    })
    return
  }

  const remindedUids = new Set<string>()
  const mailCfg: MailConfig = { email: config.email, authCode: config.authCode }
  registerCheckMailTool(ctx.tools as never, mailCfg, remindedUids)

  ctx.effect(() => {
    void ensureTask(schedule, config).catch((e) => {
      ctx.logger?.error?.(`[mail-163-reminder] failed to ensure schedule task: ${e instanceof Error ? e.message : String(e)}`)
    })
    return async () => {
      try {
        await cleanupTasks(schedule)
      } catch (error) {
        // Best-effort cleanup; plugin is unloading anyway.
        void error
      }
      remindedUids.clear()
    }
  })
}

// Re-export for callers that want to drive a one-off check outside the schedule.
export { checkMail }
export { redact } from './redact.ts'
export { cleanupTasks, ensureTask, TASK_PREFIX, TASK_TITLE } from './schedule-tasks.ts'
