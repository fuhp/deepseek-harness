# dsh-mail-163-reminder

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) plugin that checks a 163 mailbox on a recurring schedule and reports new mail to a conversation.

This checkout lives in the personal fork at `plugins/dsh-mail-163-reminder/` (Feature **997**). Upstream: [justin201911/dsh-mail-163-reminder](https://github.com/justin201911/dsh-mail-163-reminder).

## How it works

On load:

1. If `enabled: false`, the plugin does **not** register the mail tool, and it still deletes leftover schedule tasks whose titles start with `dsh-mail-163-reminder:` (cold-start cleanup after a previous enabled run).
2. If `enabled: true`, it registers `check_163_mail` (IMAP `imap.163.com:993`) and ensures one recurring `@deepseek-ai/dsh-schedule` task (default every 3600 s). The target conversation’s agent calls the tool and reports the result.

On unload (fiber dispose) it deletes every schedule task with that title prefix and clears in-memory UID dedupe. Ensure and cleanup use Host `schedule.catalog()` (unpaged) so they are not truncated by `list`’s default page size.

## Configuration

Put credentials only in the **local profile** patch (under `$DSH_HOME/profiles/<name>/`), never commit real `authCode` values into this repository.

```yaml
- insert:
    - id: mail-163-reminder
      name: dsh-mail-163-reminder
      config:
        email: "you@163.com"
        authCode: "your-163-authorization-code"
        intervalSeconds: 3600
        enabled: false
        # targetSessionId: "optional-existing-session-id"
```

Schema still requires `email` / `authCode` even when `enabled: false` — use placeholders until you turn it on.

| Field | Required | Default | Notes |
| --- | --- | --- | --- |
| `email` | yes | — | 163 mailbox address (IMAP user) |
| `authCode` | yes | — | 163 IMAP authorization code (not the login password) |
| `intervalSeconds` | no | 3600 | Minimum 60 (plugin clamp + Host schedule) |
| `enabled` | no | false | Must be `true` to register the tool and ensure the task |
| `targetSessionId` | no | — | Existing session id. Omit and the task target is `new_once`. The Web Host in this fork cannot create sessions, so `ensureTask` fails and the task is not stored until this field names an existing session. |

Changing `intervalSeconds` (or target) does **not** update an already-created task with the same title. Delete that task (or change the title in code) and reload so `ensureTask` can recreate it.

Credentials are read only from configuration and are redacted from tool error strings; do not log `config`.

## Install (this fork)

Requires DSH **0.3.x** (`engines.dsh`: `>=0.3.0-0 <0.4.0`).

Do **not** load this plugin with `--patch` alone: peers resolve from a profile installation.

From the repository root (after a local build):

```sh
cd plugins/dsh-mail-163-reminder
npm ci --ignore-scripts --legacy-peer-deps --registry https://registry.npmjs.org
npm test
npm run build

# personal / demo profile only — not a shipped default profile
dsh plugin --profile <your-profile> add "$(pwd)"
dsh --profile <your-profile> --dump-config   # should list a dsh-mail-163-reminder layer
dsh --profile <your-profile>
```

Then set `enabled: true` and real credentials in that profile’s `cordis.patch.yml`.

### Preset checklist (BR-05)

- Mount this bundle only on a **narrow personal preset** that should call IMAP.
- Do **not** attach it to a wide multi-agent preset where unrelated agents would see `check_163_mail`.
- After enable, confirm the tool appears only on the expected agent’s tool list before relying on the schedule.

## Known limitations

- Reminded UIDs are in memory only; after a process restart the first successful check may report currently unread mail again.
- One enabled process per `DSH_HOME`. Schedule storage is shared, cleanup deletes every prefixed task, and UID memory does not cross processes.
- Only 163 mailbox is supported.
- `check_163_mail` is visible to agents in presets that include this plugin — constrain the preset (see checklist above).

## Smoke / acceptance notes

See Feature specs under `mai-specs/997-mail-163-reminder/` (PRD AC-01–05). Full IMAP cycles need a real authorization code and network; local verification without credentials covers build, install, and disabled cleanup path documentation.
