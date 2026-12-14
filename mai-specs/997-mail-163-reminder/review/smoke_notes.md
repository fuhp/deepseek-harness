# 冒烟记录：997 mail-163-reminder

## 2026-12-14 本机闭环

环境：`DSH_HOME=$HOME/.dsh`，profile `imap-info`，源码 `pnpm dsh --profile imap-info --no-open --port 3939`，Node `v24.20.0`（engines 警告，进程仍启动）。凭据只在本地 profile，本文不记录授权码。

| 验收 | 结果 | 证据 |
|---|---|---|
| AC-01 安装并启动 | 通过 | profile 已 link `dsh-mail-163-reminder`；Host 监听 `127.0.0.1:3939` |
| AC-02 周期任务落盘 | 通过 | `$DSH_HOME/storages/schedule.json` 出现 `kind: every`、`everySeconds: 60`、标题 `dsh-mail-163-reminder:163 邮件新邮件提醒`，目标为已有会话 `session-2da943c3-42f2-4657-bfe5-3f2cb3318a52`。未设 `targetSessionId` 时仍会因 Web Host 不能创建会话而失败 |
| AC-02 周期投递到工具再到会话 | 通过 | 会话日志中 `source.kind=schedule` 的用户消息触发 `check_163_mail`。`2026-12-14T10:31:30Z` 工具结果 `status: ok`、`newCount: 5`；下一周期 `2026-12-14T10:32:04Z` 为 `status: no_new`，助手回复「无新邮件。」同进程 UID 未再次展开 |
| AC-04 残留任务冷启动清理 | 通过 | 先有上述前缀任务；将 `enabled` 设为 `false` 后重启，`schedule.json` 不再含 `dsh-mail-163-reminder:`，Host 仍监听 3939 |
| AC-05 错误可恢复 | 通过 | 错误授权码调用 `checkMail` 返回 `status: error`，消息为 `Command failed`，不含该授权码；同一 Host 进程保持监听 |
| AC-03 凭据不入库 | 通过 | 在仓库文本中检索本地授权码，命中 0。`package-lock.json` 的 `resolved` 已全部改为 `https://registry.npmjs.org`，不再指向私网 registry |

验收后已把 `intervalSeconds` 恢复为 3600、`enabled` 恢复为 `true`，并保留 `targetSessionId`。重启后新任务 `schedule-95fbbd5c-3f4a-4994-b0b0-fb071ac7734d` 的 `everySeconds` 为 3600。

`tests/smoke-apply.test.mjs` 仍只调用 `ensureTask` / `cleanupTasks` 替身，不代替上表。

## 2026-12-14 补交（离线）

固定提交 `87bf7328b2dd063bc4138f660bae3391f8ba1ddd`。工作区未提交。

| 命令 | 退出码 | 结果 |
|---|---|---|
| `cd plugins/dsh-mail-163-reminder && npm test` | 0 | 15 pass。假邮箱覆盖新邮件、无新邮件、同一 `Set` 上的 UID 去重、认证失败脱敏、`ECONNREFUSED` 后下一次成功。apply 链路覆盖建任务、工具 JSON、dispose 删除和禁用冷启动删残留 |
| 临时目录 `npm ci --ignore-scripts --legacy-peer-deps`（registry 仅 `https://registry.npmjs.org`） | 0 | 私网 registry 解析为 0；`registry.npmjs.org` 为 91 |
| `npm run build` | 0 | `lib/index.js` 与当前 `src` 对齐 |

未覆盖：错误凭据没有再次进入真实会话；第二个共享 `DSH_HOME` 的进程未启动；本轮没有把间隔改回 60。Host 上已有的任务创建、触发、工具调用、会话结果和禁用清理证据仍以上一节为准。

## 2026-12-13 较早记录

> 环境：本机 fork；`DSH_HOME=.tools/dsh-home`；Node `v26.0.0`（engines 警告：要 `^24.22.3 || >=26.13.1`）

## 已通过

| 步骤 | 证据 |
|---|---|
| 插件依赖安装 | 插件目录 `pnpm install`（workspace 外置 `.tools/pnpm*`）→ prepare/`tsdown` 生成 `lib/index.js` |
| `npm run build` / prepare 构建 | `lib/index.js` 含 `catalog()`；指纹在构建后更新 |
| 仓库 `pnpm install` | 约 7m44s，exit 0 |
| `pnpm run build:artifacts` | 9/9 gates PASS（~101s） |
| `dsh plugin --profile mail163-smoke add <plugin>` | profile `package.json` 出现 `link:…/plugins/dsh-mail-163-reminder`；bundles 含插件 |
| `--dump-config` | 可见 `# == dsh-mail-163-reminder` / `id: mail-163-reminder`；本地 patch 的 `intervalSeconds: 60` / `enabled` 生效 |
| Host 启动（web/`--no-open`） | `dsh web: http://127.0.0.1:<port>/?token=…`（artifacts 构建后） |
| 短间隔 / 禁用清理（Host-light） | `tests/smoke-apply.test.mjs` + 既有 schedule 单测；`npm test` **8 pass** |

## 部分 / 受限

| 项 | 观察 |
|---|---|
| ensure 真实建任务 | 首次失败启动日志曾出现：`failed to ensure schedule task: This Host cannot create Sessions; choose an existing Session target.`（`target` 为默认 `new_once`）。成功启动后未在 `DSH_HOME` 找到 `schedule.json` / 前缀任务落盘；无现成 Session、未配真邮箱。 |
| 禁用清理真机 | `enabled: false` 时 Host 可启动；无残留前缀任务可观察删除结果。行为由单测 + 冷启动清理代码路径覆盖。 |
| 真 IMAP / AC-02/05 | **未跑**：无 163 授权码。 |

## 复现命令（摘要）

```sh
# 工具
export PATH="$PWD/.tools/bin:$PATH"
export DSH_HOME="$PWD/.tools/dsh-home"

# 插件
cd plugins/dsh-mail-163-reminder && pnpm install && pnpm run build && cd ../..

# Host（需已 pnpm install + build:artifacts）
pnpm dsh --profile mail163-smoke --from-default-profile web --dump-config
pnpm dsh plugin --profile mail163-smoke add "$(pwd)/plugins/dsh-mail-163-reminder"
# 编辑 $DSH_HOME/profiles/mail163-smoke/cordis.patch.yml 后：
pnpm dsh --profile mail163-smoke --no-open --port 0
```

凭据只写 `$DSH_HOME/profiles/.../cordis.patch.yml`，勿入库。
