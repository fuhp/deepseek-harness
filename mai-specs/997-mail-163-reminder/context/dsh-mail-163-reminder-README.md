# dsh-mail-163-reminder

Source: https://github.com/justin201911/dsh-mail-163-reminder

A DeepSeek Harness plugin that checks a 163 mailbox on a recurring schedule and reports new mail to a conversation.

## How it works

On load (when `enabled: true`) the plugin:

1. Registers a model-callable `check_163_mail` tool that connects to `imap.163.com:993` over SSL, lists unseen messages, and returns those not yet reported (de-duplicated by IMAP UID).
2. Ensures a recurring `@deepseek-ai/dsh-schedule` task (default every 3600 s) that delivers a check instruction to a conversation. The conversation's agent calls `check_163_mail` and reports the result.

On unload it deletes every schedule task whose title starts with `dsh-mail-163-reminder:`.

## Configuration

| Field | Required | Default | Notes |
| --- | --- | --- | --- |
| email | yes | — | 163 mailbox address, used as IMAP login user |
| authCode | yes | — | 163 IMAP authorization code (not the login password) |
| intervalSeconds | no | 3600 | Check interval; minimum 60 |
| enabled | no | false | Must be true to register the task |
| targetSessionId | no | — | Existing session to deliver to; omit to let schedule create one |

Credentials are read only from configuration and are never written to logs or tool output.

## Install

Distributed as a DSH bundle. Install into a profile:

```
dsh plugin --profile demo add ./scratch-mail-163-reminder
dsh --profile demo
```

Do not load via `--patch` source overlay: peers resolve from a DSH installation inside a profile.

Build before publishing or installing from a git/tarball checkout:

```
npm install --legacy-peer-deps
npx tsdown
```

## Known limitations

- Reminded UIDs are kept in memory only; after a restart the first run reports all currently unread mail once.
- Only 163 mailbox is supported.
- The `check_163_mail` tool is visible to any agent whose preset includes this plugin; constrain the preset to avoid ad-hoc calls.
