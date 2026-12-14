import { ImapFlow } from 'imapflow'
import { redact } from './redact.ts'

export interface MailSummary {
  readonly uid: string
  readonly from: string
  readonly subject: string
  readonly date: string
}

export type CheckMailResult =
  | { readonly status: 'ok'; readonly newCount: number; readonly mails: MailSummary[] }
  | { readonly status: 'no_new' }
  | { readonly status: 'error'; readonly message: string }

export interface MailConfig {
  readonly email: string
  readonly authCode: string
}

const HOST = 'imap.163.com'
const PORT = 993
const TIMEOUT_MS = 15_000
const MAX_FETCH = 20

/** Methods `checkMail` uses. Tests pass a fake; production opens imap.163.com. */
export interface MailboxClient {
  connect(): Promise<void>
  getMailboxLock(mailbox: string): Promise<{ release(): void }>
  search(query: { seen: false }): Promise<unknown>
  fetchOne(seq: number, query: { uid: true; envelope: true }): Promise<unknown>
  logout(): Promise<void>
}

/** Opens the mailbox session for one check. The default dials 163 IMAP. */
export type OpenMailbox = (cfg: MailConfig) => MailboxClient

function openImap163(cfg: MailConfig): MailboxClient {
  return new ImapFlow({
    host: HOST,
    port: PORT,
    secure: true,
    auth: { user: cfg.email, pass: cfg.authCode },
    logger: false,
    socketTimeout: TIMEOUT_MS,
  })
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : undefined
}

/** Read unseen mail from an already constructed mailbox client and update `remindedUids`. */
export async function readUnseen(client: MailboxClient, remindedUids: Set<string>): Promise<CheckMailResult> {
  const lock = await client.getMailboxLock('INBOX')
  try {
    const raw = await client.search({ seen: false })
    const seqs = Array.isArray(raw) ? raw.filter((item): item is number => typeof item === 'number') : []
    if (seqs.length === 0) return { status: 'no_new' }
    const mails: MailSummary[] = []
    for (const seq of seqs) {
      const msg = asRecord(await client.fetchOne(seq, { uid: true, envelope: true }))
      if (msg?.uid === undefined) continue
      const uid = String(msg.uid)
      if (remindedUids.has(uid)) continue
      const env = asRecord(msg.envelope) ?? {}
      const fromList = Array.isArray(env.from) ? env.from : []
      const from0 = asRecord(fromList[0])
      const date = env.date
      mails.push({
        uid,
        from: typeof from0?.address === 'string' ? from0.address : '',
        subject: typeof env.subject === 'string' ? env.subject : '',
        date: date instanceof Date ? date.toISOString() : typeof date === 'string' ? new Date(date).toISOString() : '',
      })
      if (mails.length >= MAX_FETCH) break
    }
    if (mails.length === 0) return { status: 'no_new' }
    for (const mail of mails) remindedUids.add(mail.uid)
    return { status: 'ok', newCount: mails.length, mails }
  } finally {
    lock.release()
  }
}

/**
 * Check unseen 163 mail, or a mailbox opened by `open` in tests.
 * @param cfg - mailbox login. The authorization code is redacted from errors.
 * @param remindedUids - UIDs already reported in this process.
 * @param open - defaults to imap.163.com:993. Tests supply a fake client.
 */
export async function checkMail(
  cfg: MailConfig,
  remindedUids: Set<string>,
  open: OpenMailbox = openImap163,
): Promise<CheckMailResult> {
  const client = open(cfg)
  try {
    await client.connect()
    return await readUnseen(client, remindedUids)
  } catch (e) {
    return { status: 'error', message: redact(e, [cfg.authCode, cfg.email]) }
  } finally {
    await client.logout().catch((error: unknown) => {
      // A failed logout must not replace the check result.
      void error
    })
  }
}
