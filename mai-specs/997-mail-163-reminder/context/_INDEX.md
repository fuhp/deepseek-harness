# 素材索引 — 997

| 文件 | 类型 | 来源与原名 | 关键内容摘要 | 收集日期 | 派生自 |
|---|---|---|---|---|---|
| [dsh-mail-163-reminder-README.md](./dsh-mail-163-reminder-README.md) | md | https://github.com/justin201911/dsh-mail-163-reminder (README 摘录；raw 拉取超时，按公开仓库说明整理) | 163 邮箱定时查收插件：IMAP 工具 + schedule 投递会话，配置 email/authCode/intervalSeconds/enabled/targetSessionId | 2026-12-13 | — |

## 关键发现

- 目标是将第三方 DSH 插件仓库 justin201911/dsh-mail-163-reminder 纳入本工程作为 Feature 997 跟踪与集成。
- 插件通过 check_163_mail 工具连接 imap.163.com:993，并用 dsh-schedule 周期性向会话投递查收指令。
- 安装路径要求使用 dsh plugin add 进入 profile，不能仅用 --patch 源码覆盖。
- 凭证仅来自配置；授权码非登录密码；已知限制含内存去重、仅支持 163。

## 开放问题

- （已落入 PRD 假设，可改）集成默认 vendoring 到 `plugins/dsh-mail-163-reminder/` + `dsh plugin add`。
- （已落入 PRD 假设，可改）个人/演示 profile，`enabled` 默认 false。
- （已落入 PRD 假设，可改）凭据仅本地配置；不做 CI 真邮箱门禁。
