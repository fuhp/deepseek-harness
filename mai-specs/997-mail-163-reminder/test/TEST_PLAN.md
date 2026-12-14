# 业务测试计划

[返回需求简报](../BRIEF.md)

有效需求来源是 [spec/PRD.md](../spec/PRD.md) 的 AC-01～AC-05。`plugins/dsh-mail-163-reminder/tests/smoke-apply.test.mjs` 只对 `ensureTask` / `cleanupTasks` 做内存替身，不执行 `apply`、Host 调度或 IMAP，不能作为这些 AC 的通过证据。

## 范围与依据

验证个人 profile 上的 163 邮件提醒：插件可安装，启用后周期任务落盘并向已有会话投递查收，会话出现查收结果，禁用冷启动清掉残留任务，错误授权码时 Host 仍可用且结果不含授权码明文。

## 已有测试覆盖

| 需求 / 业务行为 | 已有测试或入口 | 覆盖范围及结果依据 | 仍需补验的部分 |
|---|---|---|---|
| 同名任务不重复创建、前缀任务可删 | `tests/schedule-tasks.test.mjs`、`tests/smoke-apply.test.mjs`、`tests/apply-chain.test.mjs` | 内存 `catalog`；apply 链路含启用建任务、dispose 删除、禁用删残留 | 第二个共享 `DSH_HOME` 的 Host |
| 新邮件、无新邮件、UID 去重、认证或断网及恢复 | `tests/imap-fake.test.mjs` | 隔离邮箱替身，不连接 `imap.163.com`，不使用真实授权码 | 不替代已保留的真实 IMAP Host 证据 |
| 错误串脱敏 | `tests/redact.test.mjs`、假邮箱认证用例 | 字符串替换；假授权码不出现在 `message` | 真实会话里不再注入一次错误凭据 |
| 安装进 profile | `dsh plugin --profile <profile> add` | imap-info 已安装并在 `127.0.0.1:3939` 启动 | 本轮不重复安装 |

## 待验业务用例

### TC-01：安装并加载插件

- 关联需求：[AC-01](../spec/PRD.md)
- 前提与数据：本仓库已 `pnpm run build:artifacts`；插件已 `npm run build`；profile 使用 `pnpm dsh`，不用低于 0.3 的全局 `dsh`
- 操作步骤：
  1. `DSH_HOME="$HOME/.dsh" pnpm dsh plugin --profile <profile> add plugins/dsh-mail-163-reminder`
  2. 启动 `DSH_HOME="$HOME/.dsh" pnpm dsh --profile <profile> --no-open`
- 预期结果：profile 依赖含 `dsh-mail-163-reminder`；启动不因 engines 拒绝插件
- 验证方式与证据：profile `package.json` 与启动日志
- 清理：无

### TC-02：周期任务落盘并在会话给出查收结果

- 关联需求：[AC-02](../spec/PRD.md)
- 前提与数据：`enabled: true`，合法邮箱与授权码只在本地 `cordis.patch.yml`；`intervalSeconds` 取 60；`targetSessionId` 为该 Host 上已有会话
- 操作步骤：
  1. 在 Web UI 新建会话，把会话 id 写入 `targetSessionId`
  2. 重启该 profile
  3. 查看 `$DSH_HOME/storages/schedule.json` 是否有标题 `dsh-mail-163-reminder:163 邮件新邮件提醒`、`kind: every`、间隔 60、目标为该会话
  4. 等待至少一个调度周期，打开该会话
- 预期结果：任务已落盘；会话中出现新邮件报告或无新邮件说明；同进程内已报告 UID 不重复刷屏
- 验证方式与证据：schedule 存储摘录（不含授权码）与会话文本
- 清理：验收后把 `intervalSeconds` 恢复为 3600，避免持续消耗模型调用

### TC-03：凭据不入库、不出现在结果中

- 关联需求：[AC-03](../spec/PRD.md)
- 前提与数据：本地 patch 含授权码；仓库内样例仍是占位符
- 操作步骤：
  1. 在插件目录与 `mai-specs/` 搜索授权码明文
  2. 查看 TC-02 会话文本与 Host 日志
- 预期结果：Git 跟踪文件与会话/日志摘录中没有授权码明文
- 验证方式与证据：检索命令只报告是否命中，不打印授权码
- 清理：无

### TC-04：禁用冷启动删除残留任务

- 关联需求：[AC-04](../spec/PRD.md)
- 前提与数据：TC-02 已留下前缀任务
- 操作步骤：
  1. 将 `enabled` 设为 `false` 并重启 Host（不依赖旧进程的 dispose）
  2. 再读 schedule 存储
- 预期结果：标题前缀 `dsh-mail-163-reminder:` 的任务被删除；Host 仍可访问
- 验证方式与证据：重启后的 schedule 存储与监听端口
- 清理：若要继续使用，把 `enabled` 设回 `true` 并再次重启，确认任务按 `targetSessionId` 重建

### TC-05：错误授权码可恢复

- 关联需求：[AC-05](../spec/PRD.md)
- 前提与数据：Host 已启动；用错误授权码调用 `checkMail`，不把错误授权码写入仓库
- 操作步骤：
  1. 用错误授权码执行一次 IMAP 查收
  2. 确认 Host 进程仍在监听
- 预期结果：结果为失败说明且不含授权码明文；Host 不退出
- 验证方式与证据：工具返回的 `status` 与 `message` 类别；`lsof` 仍见端口
- 清理：不修改已保存的正确授权码

## 待确认与补齐事项

Web Host 不能为 `new_once` 创建会话。未设置 `targetSessionId` 时周期任务不会落盘。验收必须先有会话 id。

## 执行结果

| 用例 / 已有测试引用 | 结果 | 实际观察与证据 | 问题或复验事项 |
|---|---|---|---|
| TC-01 | 通过 | 2026-12-14，profile `imap-info`，源码 DSH `0.3.0-rc.1`，Host 监听 `127.0.0.1:3939`，插件已安装 | 无 |
| TC-02 | 通过 | `schedule.json` 在 `everySeconds: 60` 时落盘；`10:31:30Z` 工具 `newCount: 5`；`10:32:04Z` 为 `no_new`，会话回复「无新邮件。」随后间隔恢复为 3600，任务 id `schedule-95fbbd5c-3f4a-4994-b0b0-fb071ac7734d` | 目标会话是当时 Web UI 选中的 `session-2da943c3-42f2-4657-bfe5-3f2cb3318a52` |
| TC-03 | 通过 | 仓库文本检索本地授权码，命中 0 | 无 |
| TC-04 | 通过 | `enabled: false` 冷启动后 `schedule.json` 无 `dsh-mail-163-reminder:`；端口仍监听。之后已把 `enabled` 设回 `true` 并确认 3600 秒任务重建 | 无 |
| TC-05 | 通过 | 错误授权码的 `checkMail` 返回 `status: error`、`Command failed`，消息不含该授权码；Host 未退出。假邮箱另覆盖认证失败脱敏与断网后恢复 | 未在会话里再注入一次错误凭据 |

## 结果矩阵

固定提交 `87bf7328b2dd063bc4138f660bae3391f8ba1ddd`（`git rev-parse HEAD`）。本矩阵的离线命令跑在该提交之上的未提交工作区。既有 Host 证据继续有效，本轮没有把 `intervalSeconds` 改回 60，也没有再打一次模型。

| 项 | 层 | 结果 | 脱敏证据 | 命令与退出码 |
|---|---|---|---|---|
| AC-01 安装并启动 | Host | 通过 | profile `imap-info`，插件已安装，`127.0.0.1:3939` | 沿用 2026-12-14 已启动 Host |
| AC-02 任务创建 | Host | 通过 | 标题 `dsh-mail-163-reminder:163 邮件新邮件提醒`，`kind: every`；先 `everySeconds: 60`，恢复后任务 `schedule-95fbbd5c-3f4a-4994-b0b0-fb071ac7734d` 为 3600；目标 `session-2da943c3-42f2-4657-bfe5-3f2cb3318a52` | 沿用已有 `targetSessionId` |
| AC-02 触发、工具、会话 | Host | 通过 | `source.kind=schedule` 触发 `check_163_mail`。`2026-12-14T10:31:30Z` 为 `status: ok`、`newCount: 5`；`2026-12-14T10:32:04Z` 为 `status: no_new`，助手回复「无新邮件。」 | 同上 |
| AC-03 凭据 | 仓库检索 | 通过 | 本地授权码命中 0。样例与假邮箱只用占位符 | 检索只记命中数 |
| AC-04 禁用 / 卸载清理 | Host + apply | 通过 | `enabled: false` 冷启动后 `schedule.json` 无前缀任务，端口仍监听。apply 链路：禁用删除残留且不注册工具；dispose 删除前缀任务 | Host 沿用；`npm test` 退出码 0 |
| AC-05 错误与恢复 | Host + 替身 | 通过 | Host：`status: error`，消息 `Command failed`，不含授权码，进程未退出。替身：认证失败消息不含 `fixture-auth-code` 且 logout；`ECONNREFUSED` 后下一次 `status: ok` | Host 为直接 `checkMail`；替身在 `npm test` |
| 新邮件 / 无新邮件 / UID 去重 | 替身 | 通过 | 同一 `Set` 第一次 `newCount: 1`，第二次 `no_new`；空邮箱为 `no_new` | `npm test` 退出码 0 |
| apply 完整链路 | `tests/apply-chain.test.mjs` | 通过 | 启用后一个 session 目标、`every_seconds: 60`；工具回调先 `ok` 再 `no_new`；`src/index.ts` 调用 `attachReminder` 与 `registerCheckMailTool` | `npm test` 退出码 0 |
| 按锁安装 | 公开 registry | 通过 | 临时目录只放 `package.json` 与 `package-lock.json`。私网 registry 解析为 0，`registry.npmjs.org` 为 91 | `npm ci --ignore-scripts --legacy-peer-deps` 退出码 0 |
| 构建产物 | `npm run build` | 通过 | `lib/index.js` 含禁用清理字符串与 `catalog` | 退出码 0 |

`cd plugins/dsh-mail-163-reminder && npm test` 为 15 pass、0 fail，退出码 0。其中 8 条是补交前已通过的 schedule、redact 与 smoke-apply，继续认可。smoke-apply 仍然只测 `ensureTask` / `cleanupTasks`，不单独充当 AC。

## 未覆盖范围

- 未在真实会话中再次注入错误授权码。
- 未启动第二个共享同一 `DSH_HOME` 的 Host。适用边界是单实例，见 [TECH_DESIGN.md](../design/TECH_DESIGN.md) §2.1.4。
- 同名 active 任务不原地更新间隔或目标。
- UID 去重不跨进程、不跨重启。
- 本机 Node `v24.20.0` 低于根 `engines` 的 `^24.22.3 || >=26.13.1`，启动只有警告。
- 本轮未重跑全仓库干净克隆的 `pnpm install` 与 `pnpm run build:artifacts`。插件锁安装已按上表用 `npm ci` 验证。
