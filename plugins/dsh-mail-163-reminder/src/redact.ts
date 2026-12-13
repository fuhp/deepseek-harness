/** Redact credentials from an error before surfacing it to the model or logs. */
export function redact(error: unknown, secrets: readonly string[]): string {
  let text = error instanceof Error ? error.message : String(error)
  for (const secret of secrets) {
    if (secret && secret.length > 0) text = text.split(secret).join('***')
  }
  // Replace common IMAP error codes that may carry server response detail.
  text = text.replace(/AUTHENTICATION(?:FAILED|NOTSUPPORTED)[^\n]*/gi, 'IMAP authentication failed')
  text = text.replace(/(?:^|\s)UNAVAILABLE[^\n]*/gi, 'IMAP service unavailable')
  return text
}
