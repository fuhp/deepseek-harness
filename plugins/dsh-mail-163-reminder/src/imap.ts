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

/** Connect to 163 IMAP, list unseen messages, and return those not yet reminded. */
export async function checkMail(
  cfg: MailConfig,
  remindedUids: Set<string>,
): Promise<CheckMailResult> {
  const client = new ImapFlow({
    host: HOST,
    port: PORT,
    secure: true,
    auth: { user: cfg.email, pass: cfg.authCode },
    logger: false,
    socketTimeout: TIMEOUT_MS,
  })
  try {
    await client.connect()
    const lock = await client.getMailboxLock('INBOX')
    try {
      const seqs: false | number[] = await client.search({ seen: false })
      if (!Array.isArray(seqs) || seqs.length === 0) return { status: 'no_new' }
      const mails: MailSummary[] = []
      for (const seq of seqs) {
        const msg = await client.fetchOne(seq, { uid: true, envelope: true })
        if (!msg || msg.uid === undefined) continue
        const uid = String(msg.uid)
        if (remindedUids.has(uid)) continue
        const env = msg.envelope ?? {}
        mails.push({
          uid,
          from: env.from?.[0]?.address ?? '',
          subject: env.subject ?? '',
          date: env.date ? new Date(env.date).toISOString() : '',
        })
        if (mails.length >= MAX_FETCH) break
      }
      if (mails.length === 0) return { status: 'no_new' }
      for (const m of mails) remindedUids.add(m.uid)
      return { status: 'ok', newCount: mails.length, mails }
    } finally {
      lock.release()
    }
  } catch (e) {
    return { status: 'error', message: redact(e, [cfg.authCode, cfg.email]) }
  } finally {
    await client.logout().catch(() => {})
  }
}
