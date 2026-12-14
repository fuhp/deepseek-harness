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
function openImap163(cfg) {
	return new ImapFlow({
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
}
function asRecord(value) {
	return typeof value === "object" && value !== null ? value : void 0;
}
/** Read unseen mail from an already constructed mailbox client and update `remindedUids`. */
async function readUnseen(client, remindedUids) {
	const lock = await client.getMailboxLock("INBOX");
	try {
		const raw = await client.search({ seen: false });
		const seqs = Array.isArray(raw) ? raw.filter((item) => typeof item === "number") : [];
		if (seqs.length === 0) return { status: "no_new" };
		const mails = [];
		for (const seq of seqs) {
			const msg = asRecord(await client.fetchOne(seq, {
				uid: true,
				envelope: true
			}));
			if (msg?.uid === void 0) continue;
			const uid = String(msg.uid);
			if (remindedUids.has(uid)) continue;
			const env = asRecord(msg.envelope) ?? {};
			const from0 = asRecord((Array.isArray(env.from) ? env.from : [])[0]);
			const date = env.date;
			mails.push({
				uid,
				from: typeof from0?.address === "string" ? from0.address : "",
				subject: typeof env.subject === "string" ? env.subject : "",
				date: date instanceof Date ? date.toISOString() : typeof date === "string" ? new Date(date).toISOString() : ""
			});
			if (mails.length >= MAX_FETCH) break;
		}
		if (mails.length === 0) return { status: "no_new" };
		for (const mail of mails) remindedUids.add(mail.uid);
		return {
			status: "ok",
			newCount: mails.length,
			mails
		};
	} finally {
		lock.release();
	}
}
/**
* Check unseen 163 mail, or a mailbox opened by `open` in tests.
* @param cfg - mailbox login. The authorization code is redacted from errors.
* @param remindedUids - UIDs already reported in this process.
* @param open - defaults to imap.163.com:993. Tests supply a fake client.
*/
async function checkMail(cfg, remindedUids, open = openImap163) {
	const client = open(cfg);
	try {
		await client.connect();
		return await readUnseen(client, remindedUids);
	} catch (e) {
		return {
			status: "error",
			message: redact(e, [cfg.authCode, cfg.email])
		};
	} finally {
		await client.logout().catch((error) => {});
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
// src/lifecycle.ts
/**
* Enable or disable the reminder. `apply` delegates here so tests can run this
* without loading Cordis tool registration.
* Disabled cold start still deletes leftover prefix tasks.
* @param host - schedule service and effect registration.
* @param config - profile config.
* @param registerTool - called only when enabled; production registers `check_163_mail`.
*/
function attachReminder(host, config, registerTool) {
	if (!config.enabled) {
		host.effect(() => {
			cleanupTasks(host.schedule).catch((error) => {
				host.logger?.error?.(`[mail-163-reminder] failed to cleanup schedule tasks while disabled: ${error instanceof Error ? error.message : String(error)}`);
			});
			return () => {};
		});
		return;
	}
	const remindedUids = /* @__PURE__ */ new Set();
	registerTool({
		email: config.email,
		authCode: config.authCode
	}, remindedUids);
	host.effect(() => {
		ensureTask(host.schedule, config).catch((error) => {
			host.logger?.error?.(`[mail-163-reminder] failed to ensure schedule task: ${error instanceof Error ? error.message : String(error)}`);
		});
		return async () => {
			try {
				await cleanupTasks(host.schedule);
			} catch (error) {}
			remindedUids.clear();
		};
	});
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
	const host = ctx;
	attachReminder({
		schedule: host.schedule,
		effect: (run) => {
			host.effect(run);
		},
		logger: host.logger
	}, config, (cfg, remindedUids) => {
		registerCheckMailTool(host.tools, cfg, remindedUids);
	});
}
export { Config, TASK_PREFIX, TASK_TITLE, apply, checkMail, cleanupTasks, ensureTask, inject, name, redact };
