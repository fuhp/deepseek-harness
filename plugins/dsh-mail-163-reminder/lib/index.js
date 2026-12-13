import Schema from "@deepseek-ai/schemastery";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { ImapFlow } from "imapflow";
// src/redact.ts
/** Redact credentials from an error before surfacing it to the model or logs. */
function redact(error, secrets) {
	let text = error instanceof Error ? error.message : String(error);
	for (const secret of secrets) if (secret && secret.length > 0) text = text.split(secret).join("***");
	text = text.replace(/AUTHENTICATION(?:FAILED|NOTSUPPORTED)[^\n]*/gi, "IMAP authentication failed");
	text = text.replace(/(?:^|\s)UNAVAILABLE[^\n]*/gi, "IMAP service unavailable");
	return text;
}
// src/imap.ts
const HOST = "imap.163.com";
const PORT = 993;
const TIMEOUT_MS = 15e3;
const MAX_FETCH = 20;
/** Connect to 163 IMAP, list unseen messages, and return those not yet reminded. */
async function checkMail(cfg, remindedUids) {
	const client = new ImapFlow({
		host: HOST,
		port: PORT,
		secure: true,
		auth: {
			user: cfg.email,
			pass: cfg.authCode
		},
		logger: false,
		socketTimeout: TIMEOUT_MS
	});
	try {
		await client.connect();
		const lock = await client.getMailboxLock("INBOX");
		try {
			const seqs = await client.search({ seen: false });
			if (!Array.isArray(seqs) || seqs.length === 0) return { status: "no_new" };
			const mails = [];
			for (const seq of seqs) {
				const msg = await client.fetchOne(seq, {
					uid: true,
					envelope: true
				});
				if (!msg || msg.uid === void 0) continue;
				const uid = String(msg.uid);
				if (remindedUids.has(uid)) continue;
				const env = msg.envelope ?? {};
				mails.push({
					uid,
					from: env.from?.[0]?.address ?? "",
					subject: env.subject ?? "",
					date: env.date ? new Date(env.date).toISOString() : ""
				});
				if (mails.length >= MAX_FETCH) break;
			}
			if (mails.length === 0) return { status: "no_new" };
			for (const m of mails) remindedUids.add(m.uid);
			return {
				status: "ok",
				newCount: mails.length,
				mails
			};
		} finally {
			lock.release();
		}
	} catch (e) {
		return {
			status: "error",
			message: redact(e, [cfg.authCode, cfg.email])
		};
	} finally {
		await client.logout().catch(() => {});
	}
}
// src/tool.ts
/** Register the model-callable `check_163_mail` tool. Returns the disposer from ctx.tools.register. */
function registerCheckMailTool(tools, cfg, remindedUids) {
	return tools.register(defineTool({
		name: "check_163_mail",
		description: "Check the configured 163 mailbox for unread messages that have not been reported yet. Returns a JSON string: {status:\"ok\",newCount,mails:[{uid,from,subject,date}]}, {status:\"no_new\"}, or {status:\"error\",message}.",
		parameters: {},
		output: {
			schema: { type: "string" },
			render: (_args, value) => [{
				type: "text",
				text: value
			}]
		},
		timeoutMs: 15e3,
		async execute() {
			const result = await checkMail(cfg, remindedUids);
			return JSON.stringify(result);
		}
	}));
}
// src/schedule-tasks.ts
/** Title prefix for every schedule task owned by this plugin. */
const TASK_PREFIX = "dsh-mail-163-reminder:";
/** Exact title of the single recurring check task. */
const TASK_TITLE = `${TASK_PREFIX}163 邮件新邮件提醒`;
const CHECK_PROMPT = "调用 check_163_mail 工具检查我的 163 邮箱新邮件。有新邮件则报告数量、发件人、主题；无新邮件则简短说明无新邮件；失败则报告失败原因。";
const MIN_INTERVAL = 60;
/**
* Idempotently ensure the recurring check task exists.
* Uses `catalog()` so the lookup is not truncated by `list` pagination.
* @param schedule - Host schedule service.
* @param cfg - Interval and optional target session.
*/
async function ensureTask(schedule, cfg) {
	if ((await schedule.catalog()).find((t) => t.status === "active" && t.title === "dsh-mail-163-reminder:163 邮件新邮件提醒")) return;
	const everySeconds = Math.max(MIN_INTERVAL, Math.trunc(cfg.intervalSeconds));
	await schedule.create({
		title: TASK_TITLE,
		prompt: CHECK_PROMPT,
		timing: {
			kind: "every",
			every_seconds: everySeconds
		},
		target: cfg.targetSessionId ? {
			kind: "session",
			sessionId: cfg.targetSessionId
		} : { kind: "new_once" }
	});
}
/**
* Delete every task whose title carries this plugin's prefix.
* Uses `catalog()` so cleanup is not truncated by `list` pagination.
* @param schedule - Host schedule service.
*/
async function cleanupTasks(schedule) {
	const entries = await schedule.catalog();
	for (const t of entries.filter((i) => i.title.startsWith(TASK_PREFIX))) await schedule.edit({
		id: t.id,
		action: "delete"
	}).catch((error) => {});
}
// src/index.ts
const name = "mail-163-reminder";
const inject = ["tools", "schedule"];
const Config = Schema.object({
	email: Schema.string().required().description("163 mailbox address used as IMAP login user."),
	authCode: Schema.string().required().description("163 IMAP authorization code (not the login password)."),
	intervalSeconds: Schema.number().default(3600).description("Check interval in seconds; minimum 60."),
	enabled: Schema.boolean().default(false).description("Enable the recurring check task."),
	targetSessionId: Schema.string().description("Existing session id to deliver to; omit to let schedule create one.")
});
function apply(ctx, config) {
	const schedule = ctx.schedule;
	if (!config.enabled) {
		ctx.effect(() => {
			cleanupTasks(schedule).catch((e) => {
				ctx.logger?.error?.(`[mail-163-reminder] failed to cleanup schedule tasks while disabled: ${e instanceof Error ? e.message : String(e)}`);
			});
			return () => {};
		});
		return;
	}
	const remindedUids = /* @__PURE__ */ new Set();
	const mailCfg = {
		email: config.email,
		authCode: config.authCode
	};
	registerCheckMailTool(ctx.tools, mailCfg, remindedUids);
	ctx.effect(() => {
		ensureTask(schedule, config).catch((e) => {
			ctx.logger?.error?.(`[mail-163-reminder] failed to ensure schedule task: ${e instanceof Error ? e.message : String(e)}`);
		});
		return async () => {
			try {
				await cleanupTasks(schedule);
			} catch (error) {}
			remindedUids.clear();
		};
	});
}
export { Config, TASK_PREFIX, TASK_TITLE, apply, checkMail, cleanupTasks, ensureTask, inject, name, redact };
