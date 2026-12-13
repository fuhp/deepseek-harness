import { defineTool } from '@deepseek-ai/dsh-tools'
import { checkMail, type MailConfig } from './imap.ts'

/** Register the model-callable `check_163_mail` tool. Returns the disposer from ctx.tools.register. */
export function registerCheckMailTool(tools: any, cfg: MailConfig, remindedUids: Set<string>): unknown {
  return tools.register(
    defineTool({
      name: 'check_163_mail',
      description:
        'Check the configured 163 mailbox for unread messages that have not been reported yet. Returns a JSON string: {status:"ok",newCount,mails:[{uid,from,subject,date}]}, {status:"no_new"}, or {status:"error",message}.',
      parameters: {},
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      timeoutMs: 15_000,
      async execute() {
        const result = await checkMail(cfg, remindedUids)
        return JSON.stringify(result)
      },
    }),
  )
}
