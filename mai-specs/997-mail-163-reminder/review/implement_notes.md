# 实施记录：997 接入 163 邮箱提醒插件

> 日期：2026-12-13 | 对照：[TECH_DESIGN.md](../design/TECH_DESIGN.md)、[design_review.md](./design_review.md)、[code_review.md](./code_review.md) | Phase 未由本记录推进

## 已完成

| 任务 | 结果 |
|---|---|
| T1 Vendor | 上游 zip 落入 `plugins/dsh-mail-163-reminder/`（含 `src/`、`lib/`、`cordis.patch.yml`、`locale/`） |
| T2 引擎 | `engines.dsh` → `>=0.3.0-0 <0.4.0`；peer：`dsh-schedule`/`dsh-tools` 对齐 0.3 主线；`cordis` ≥1 &lt;5；`schemastery` 3.x |
| 设计 P1-1(A) | `enabled:false` 时仍 `cleanupTasks`（`src/index.ts` + `lib/index.js`） |
| T3 文档 | README：本 fork 安装、禁 `--patch`、凭据、间隔不更新、BR-05 预设清单、冷启动清理、`catalog()` 说明 |
| gitignore | `/plugins/**/node_modules/`、`.env`、`*.local.yml`；**code review P1-1**：根 `.gitignore` 例外 `!/plugins/dsh-mail-163-reminder/lib/**` |
| code review P1-2 | `ensureTask` / `cleanupTasks` 改用未分页的 `schedule.catalog()`（`src/schedule-tasks.ts`）；`lib/index.js` 已同步 |
| P2-1（顺带） | dispose / 单条 delete 的空 `catch` 命名为 `error` |
| 单元测试 | `redact.test.mjs` + `schedule-tasks.test.mjs`（&gt;100 填充任务下 ensure 不重复、cleanup 删光前缀） |

## 验证证据

- 插件目录 `pnpm install` + `pnpm run build`（prepare/`tsdown`）→ `lib/index.js` 含 `catalog()`。
- `node --experimental-strip-types --test tests/*.test.mjs` → **8 pass**（含短间隔 ensure / 禁用 cleanup 冒烟）。
- 仓库 `pnpm install` + `pnpm run build:artifacts`（9/9 PASS）。
- `dsh plugin --profile mail163-smoke add` + `--dump-config` 可见插件层与本地 `intervalSeconds: 60` 配置（AC-01 安装路径）。
- Host `dsh --profile mail163-smoke --no-open` 可启动（artifacts 后）；`enabled:false` 亦可启动。
- ensure 在无可用 Session 时曾报：`This Host cannot create Sessions; choose an existing Session target.`（默认 `new_once`）；未做真 IMAP。
- 明细：[smoke_notes.md](./smoke_notes.md)。

## 评审条件落实

| 条件 | 状态 |
|---|---|
| 设计 P1-1(A) 禁用冷启动清理 | 已实现 |
| 设计 P1-2 BR-05 README 清单 | 已写入 README |
| 设计 P1-3 T2 引擎 | 已改 package.json；**安装实测待本机 dsh** |
| 代码评审 P1-1 `lib/` 可入库 | 根 ignore 例外已加；`lib/index.js` 对 git 可见 |
| 代码评审 P1-2 list 分页 | 已改 `catalog()` + 单测覆盖大 catalog |

## 安全备注

上游 zip 内 `profile/cordis.patch.yml` 曾含真实邮箱与授权码；已替换为占位符。**请在 163 邮箱侧作废并轮换该授权码**（即使未提交，也曾出现在检出副本中）。

## 剩余缺口

1. 配置**真实** 163 授权码与可用 `targetSessionId`（或可建 Session 的 Host），验证 AC-02 周期/手动查收与 AC-05 错误路径。
2. 在已有前缀任务前提下验证 AC-04 冷启动清理删光（当前无落盘残留任务可观察）。
3. 建议使用 Node `^24.22.3 || >=26.13.1`（本机 `v26.0.0` 仅警告）。
