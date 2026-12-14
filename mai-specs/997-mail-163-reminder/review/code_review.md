# 代码评审：997 接入 163 邮箱提醒插件

> 状态：建议合并 | 评审日期：2026-12-13（复评） | 需求源：[spec/PRD.md](../spec/PRD.md) | 设计：[design/TECH_DESIGN.md](../design/TECH_DESIGN.md) | 设计评审：[design_review.md](./design_review.md) | 实施：[implement_notes.md](./implement_notes.md)
> 比较基线：HEAD `a9ef6210c84d8c789ac40a3595c9e65b3344ae48`；工作区含已跟踪修改 `.gitignore`（`M`）及未跟踪插件/specs；无 staged 内容
> 上次评审：同日「有条件合并」；本轮复核 P1-1 / P1-2 修复
> [返回需求简报](../BRIEF.md)

## 总体结论

**建议合并（代码就绪）。**

上一轮阻断级代码问题已关闭：根 ignore 例外使 `lib/index.js` 可入库；`ensureTask` / `cleanupTasks` 改用未分页 `schedule.catalog()`，并有 &gt;100 填充任务单测。设计评审条件（冷启动清理、BR-05 文档、`engines.dsh` 0.3.x）与凭据占位仍成立。未发现新的 **P0** / 未关闭 **P1** 代码缺陷。

2026-12-14 补记：AC-01/02/04/05 的 Host 与 IMAP 证据已写入 [smoke_notes.md](./smoke_notes.md) 和 [test/TEST_PLAN.md](../test/TEST_PLAN.md)。`tests/smoke-apply.test.mjs` 的替身通过仍然不能单独充当这些 AC。下文「未做」表保留 2026-12-13 评审当时的状态。

2026-12-14 补交状态：`apply` 委托 `attachReminder`；`tests/apply-chain.test.mjs` 覆盖启用建任务、工具结果、dispose 清理和禁用冷启动删残留；`tests/imap-fake.test.mjs` 覆盖新邮件、无新邮件、UID 去重、认证失败与断网后恢复。插件目录 `npm test` 15 pass，退出码 0；`npm run build` 退出码 0，`lib/index.js` 由该次 tsdown 生成。公开 registry 锁文件在临时目录 `npm ci` 退出码 0（私网解析 0，`registry.npmjs.org` 91）。固定提交 `87bf7328b2dd063bc4138f660bae3391f8ba1ddd`；补交改动在该提交之上的工作区。适用边界是一个 `DSH_HOME` 一个已启用进程，见技术方案 §2.1.4。V-3～V-6 的当前证据在测试计划结果矩阵，不再以「未做」作为补交结论。

## 范围与证据

| 项 | 内容 |
|---|---|
| 目标 | Feature 997 复评：对照 PRD AC + 关闭上次 P1 |
| 基线 | HEAD `a9ef6210`；`.gitignore` unstaged；其余相关路径 untracked |
| 指纹（SHA256 前 12） | `.gitignore` `b28d3da7c57c`；`package.json` `ed3fcac5afa7`；`src/schedule-tasks.ts` `b5a2a83726e7`；`src/index.ts` `61b321e6bcc9`；`lib/index.js` `1eaee68458d1`；`tests/schedule-tasks.test.mjs` `524fd37aecec` |
| 已执行 | `cd plugins/dsh-mail-163-reminder && npm test` → **6 pass**；`git check-ignore -q …/lib/index.js` → exit **1**（未忽略）；`git status` 显示 `?? …/lib/index.js` |
| 静态 | `src`/`lib` 均无 `schedule.list`；均调用 `catalog()`；样例 `authCode` 为占位符 |
| 未执行 | `dsh plugin add`、真 IMAP、冷启动删任务观察 |
| 限制 | 本环境未跑 Host；`lib` 曾手工对齐（`tsdown` 未在本机装稳），语义与 `src` 一致但非本次 `npm run build` 产物 |

### 需求 → 实现 → 测试对照

| AC / 契约 | 实现证据 | 测试 / 验证 |
|---|---|---|
| AC-01 可安装 | `engines.dsh` 0.3.x；README `plugin add`；`lib/` 可跟踪 | 单元/静态 OK；**Host 安装未跑** |
| AC-02 周期查收 | `ensureTask`（catalog）+ 工具 + IMAP | ensure 单测；IMAP/调度人工待验 |
| AC-03 凭据 | `redact`；占位配置 | 脱敏单测；样例 OK |
| AC-04 禁用清理 | `enabled:false` → `cleanupTasks`；catalog 全量 | cleanup 大 catalog 单测；真机冷启动待验 |
| AC-05 错误可恢复 | `checkMail` → `{status:"error",…}` | 无故障注入 e2e |
| 上次 P1-1 `lib/` ignore | `.gitignore` L67–68 例外 | **已关闭**（check-ignore exit 1 + status `??`） |
| 上次 P1-2 list 分页 | `schedule-tasks.ts` L42–67；`lib` 同步 | **已关闭**（6 测中 4 条覆盖 ensure/cleanup） |

## 关键发现

### 已关闭（上次 P1-1）

- **复核**：`!/plugins/dsh-mail-163-reminder/lib/` 与 `!/plugins/dsh-mail-163-reminder/lib/**`；`git check-ignore -q` exit 1；工作区可见 `lib/index.js`。
- **结论**：关闭。入库时仍须显式 `git add` 该路径。

### 已关闭（上次 P1-2）

- **复核**：`ensureTask` / `cleanupTasks` 仅用 `catalog()`（`src/schedule-tasks.ts` L43、L61；`lib/index.js` L112、L130）；无 `list` 调用；单测覆盖 120/110 条填充 + 前缀任务。
- **结论**：关闭。

### 已关闭（上次 P2-1）

- **复核**：`src/index.ts` L54–56、`schedule-tasks.ts` L63–66 使用命名 `error`。
- **结论**：关闭。

### 已关闭（上次 P2-3 主体）

- **复核**：新增 `tests/schedule-tasks.test.mjs`；`npm test` 6 pass。
- **结论**：关闭「无 ensure/cleanup 替身测试」；apply 冷启动路径仍无 Host 级测试（可接受）。

### P2-1：`src` 与 `lib` 依赖手工同步（残留风险）

- **证据**：implement_notes 记载本环境 `tsdown` 未装稳；`lib` 为手工对齐；`package.json` `prepare`/`build` 仍指向 tsdown。
- **触发**：只改 `src/` 未 rebuild 即发布/安装。
- **影响**：入口与源码短暂漂移；当前抽样 catalog/禁用清理字符串一致。
- **是否阻断**：否。
- **最小动作**：本机 `npm install --legacy-peer-deps && npm run build` 后提交生成的 `lib/`；或 CI/习惯性在改 src 后重建。
- **2026-12-14 补交**：已执行 `npm run build`（退出码 0），当前 `lib/index.js` 来自该次构建。未提交。

### P2-2：`tools: any` 与宽 `cordis` peer（沿用）

- **证据**：`src/tool.ts` L5；`peerDependencies['@deepseek-ai/cordis']` `>=1 <5`。
- **是否阻断**：否（个人插件可接受）。

## 待验证事项

| 项 | 动作 | 完成条件 | 状态 |
|---|---|---|---|
| V-1 | `lib/` 可版本管理 | check-ignore 不忽略；status 可见 | **已完成** |
| V-2 | catalog ensure/cleanup | 大 catalog 单测通过 | **已完成** |
| V-3 | `npm run build` + `dsh plugin add` + dump-config | AC-01 | 未做（阻断验收宣称） |
| V-4 | 真邮箱短间隔 / 手动工具 | AC-02、COPY-01/02 | 未做 |
| V-5 | `enabled:false` 冷启动无前缀任务 | AC-04 | 未做 |
| V-6 | 错误凭据或断网 | AC-05、COPY-03 | 未做 |

已执行：`npm test`（插件目录，6 pass，退出码 0）；ignore 与 catalog 静态/命令复核如上。

2026-12-14 当前状态（上表是 2026-12-13 快照）：

| 项 | 当前状态 | 证据 |
|---|---|---|
| V-3 安装与启动 | 已有 Host 证据 | [smoke_notes.md](./smoke_notes.md) AC-01 |
| V-4 周期查收 | 已有 Host 证据；替身补新邮件 / 无新邮件 / UID | 测试计划 TC-02；`tests/imap-fake.test.mjs` |
| V-5 禁用冷启动 | 已有 Host 证据；apply 链路复现残留删除 | 测试计划 TC-04；`tests/apply-chain.test.mjs` |
| V-6 错误与恢复 | Host 上直接 `checkMail` 一次；替身覆盖认证与断网后恢复 | 测试计划 TC-05。未在会话里再注入错误凭据 |
| 锁文件按锁安装 | 通过 | 临时目录 `npm ci` 退出码 0 |

## 其他建议

- 本机装好依赖后跑一次 `npm run build`，用生成物替换/确认手工 `lib`（关闭 P2-1）。
- 确认 163 侧已轮换曾出现在上游样例中的授权码（implement_notes 安全备注）。
- 业务冒烟 V-3～V-6 完成后即可按项目约定结项；需要正式用例表时再开 `my-create-test-plan`。

## 无重要未关闭问题说明

相对上一轮：代码侧 **P1-1、P1-2** 与 **P2-1（空 catch）、P2-3（缺单测）** 已关闭。剩余为真机 AC 证据与可选类型/构建卫生项，不构成再次「修改后重新审查」的代码阻塞。
