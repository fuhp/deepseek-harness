import type { MailConfig } from './imap.ts'
import { cleanupTasks, ensureTask, type ScheduleServiceLike } from './schedule-tasks.ts'

/** Host pieces `apply` uses. One process owns one in-memory reminder set and one schedule title. */
export interface ReminderHost {
  readonly schedule: ScheduleServiceLike
  effect(run: () => void | (() => void | Promise<void>)): void
  logger?: { error?: (message: string) => void }
}

export interface ReminderConfig {
  readonly email: string
  readonly authCode: string
  readonly intervalSeconds: number
  readonly enabled: boolean
  readonly targetSessionId?: string
}

/**
 * Enable or disable the reminder. `apply` delegates here so tests can run this
 * without loading Cordis tool registration.
 * Disabled cold start still deletes leftover prefix tasks.
 * @param host - schedule service and effect registration.
 * @param config - profile config.
 * @param registerTool - called only when enabled; production registers `check_163_mail`.
 */
export function attachReminder(
  host: ReminderHost,
  config: ReminderConfig,
  registerTool: (cfg: MailConfig, remindedUids: Set<string>) => void,
): void {
  if (!config.enabled) {
    host.effect(() => {
      void cleanupTasks(host.schedule).catch((error: unknown) => {
        host.logger?.error?.(
          `[mail-163-reminder] failed to cleanup schedule tasks while disabled: ${error instanceof Error ? error.message : String(error)}`,
        )
      })
      return () => {}
    })
    return
  }

  const remindedUids = new Set<string>()
  registerTool({ email: config.email, authCode: config.authCode }, remindedUids)
  host.effect(() => {
    void ensureTask(host.schedule, config).catch((error: unknown) => {
      host.logger?.error?.(
        `[mail-163-reminder] failed to ensure schedule task: ${error instanceof Error ? error.message : String(error)}`,
      )
    })
    return async () => {
      try {
        await cleanupTasks(host.schedule)
      } catch (error) {
        // Best-effort cleanup; the plugin is unloading.
        void error
      }
      remindedUids.clear()
    }
  })
}
