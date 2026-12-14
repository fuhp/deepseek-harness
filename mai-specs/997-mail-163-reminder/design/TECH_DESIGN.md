# 接入 163 邮箱提醒插件 技术方案

> Feature：997 | 有效需求来源：[spec/PRD.md](../spec/PRD.md) | Profile：standard | 模板：`mai-specs/_templates/TECH_DESIGN.tmpl.md` | 代码基线：`master` @ `a9ef6210`；上游源码抽样：`justin201911/dsh-mail-163-reminder`（zip 于 2026-12-13） | 状态：草案
> [返回需求简报](../BRIEF.md) · [HTML 审阅版](./TECH_DESIGN.html)

## 需求依据与验收

以 [PRD](../spec/PRD.md) 为唯一需求/AC 源。本方案覆盖 FR-01～FR-04、BR-01～BR-05、NFR-01/02、AC-01～05。不做：多邮箱厂商、跨重启 UID 持久化、官方默认 profile 内置、专用 GUI、并入 `packages/` 官方包。

## 1. 方案概述

### 1.1 设计目标和设计原则

- **目标闭环**：本 fork 内可构建、可 `dsh plugin add` 安装的 bundle → 本地 profile 配置凭据 → `enabled: true` 后周期 IMAP 查收 → 目标会话报告结果 → 禁用/卸载清理调度。
- **原则**：复用上游插件实现与 Host `ctx.schedule` / `ctx.tools`；不 fork 进 monorepo `packages/`；不新增密钥系统；最小改动解决 **DSH 0.3.x 引擎区间** 与安装路径。
- **硬约束**：凭据不入库、不进工具输出/日志明文；禁止仅 `--patch` 加载；`enabled` 默认 false。

### 1.2 整体架构

```mermaid
flowchart LR
  subgraph fork["本 fork 仓库"]
    P["plugins/dsh-mail-163-reminder<br/>vendored bundle"]
  end
  subgraph profile["DSH profile"]
    B["dsh.profile.bundles"]
    C["cordis 配置<br/>email/authCode/..."]
  end
  subgraph host["Host 进程"]
    T["check_163_mail 工具"]
    S["ctx.schedule"]
    I["imap.163.com:993"]
  end
  Sess["目标 Session / Agent"]
  P -->|dsh plugin add| B
  C --> P
  B --> T
  B --> S
  S -->|到期投递 CHECK_PROMPT| Sess
  Sess -->|调用工具| T
  T --> I
  T -->|JSON 结果| Sess
```

上游插件已实现：`apply` 在 `enabled` 时注册工具、`ensureTask` 创建 `timing.kind=every` 任务、卸载 `cleanupTasks`；IMAP 经 `imapflow`；错误经 `redact`。本 Feature 以 **vendor + 兼容性修补 + 本地安装约定** 交付，不重写业务内核。

### 1.3 关键决策与 Review 索引

| 决策 | 推荐及理由 | 代价与备选 | 待判断事项/确认状态 | 详情 |
| ---- | ---------- | ---------- | ------------------- | ---- |
| 落地位置 | `plugins/dsh-mail-163-reminder/`（仓库根下独立目录，不进 `packages/`） | 需单独 `npm install`/`tsdown`；备选：仅 git URL `dsh plugin add github:...` 不落库 | 已按 PRD 假设确认 | §2.3.1 |
| 引擎区间 | 将 `engines.dsh` 与相关 peer 调整为兼容本 fork 的 **0.3.x**（当前上游为 `>=0.2.0 <0.3.0`，会拒装） | 需在目标 DSH 上实测；备选：钉死旧 0.2 profile（与本 fork 现状冲突） | **实施必做** | §2.2 / §2.4 |
| 凭据存放 | 写入 **profile 本地** `cordis.patch.yml`（或用户 home 下 profile），用 `.gitignore` / 不提交规则保护；样例仅占位符 | 无 CI 真邮箱；备选：环境变量注入（上游未读 env，需改代码，首版不做） | 已确认 | §2.2 |
| Schema 必填 | 上游 `email`/`authCode` 在 Schema 层 `required`，即使 `enabled:false` 也需占位；首版 **文档约定占位**，可选后续放宽 Schema | 禁用态仍要填假值；备选：`enabled` 为 false 时字段 optional | 不阻塞 | §2.3.2 |
| 去重状态 | 保持进程内 `Set`（上游已知限制） | 重启会再报未读；备选：持久化 UID（超出 MVP） | 已接受 | PRD BR-03 |

## 2. 详细设计方案

### 2.1 核心结构设计

#### 2.1.1 数据结构设计

| 结构 | 归属 | 字段/约束 |
| ---- | ---- | --------- |
| 插件 `Config` | Cordis Schema | `email`、`authCode` 必填；`intervalSeconds` 默认 3600、运行时 `max(60, trunc)`；`enabled` 默认 false；`targetSessionId?` |
| `remindedUids` | 插件 fiber 闭包 `Set<string>` | IMAP UID 字符串；随 unload `clear` |
| Schedule 任务 | Host `ctx.schedule` | `title === 'dsh-mail-163-reminder:163 邮件新邮件提醒'`（清理用前缀 `dsh-mail-163-reminder:`）；`timing: { kind:'every', every_seconds }`；`target: { kind:'session', sessionId }` 或 `{ kind:'new_once' }` |
| 工具结果 JSON | 模型可见 | `{status:'ok',newCount,mails:[{uid,from,subject,date}]}` / `{status:'no_new'}` / `{status:'error',message}`；`message` 已经 `redact` |

不新增 SQLite/表。Schedule 持久化复用 Host 既有存储。

#### 2.1.2 数据流设计

1. Profile 启动 → Loader 加载 bundle → `apply(ctx, config)` → `attachReminder`（`src/lifecycle.ts`）。
2. `enabled === false` → `ctx.effect` 调用 `cleanupTasks`（`schedule.catalog()` 全量）删除标题前缀任务，然后 return。不注册工具、不建任务。冷启动没有旧 fiber dispose 时仍执行这次清理。
3. `enabled === true` → `registerCheckMailTool` + `ctx.effect(ensureTask / dispose 时 cleanupTasks)`。工具执行 `checkMail`；测试可传入 `open`，生产默认连接 `imap.163.com:993`。
4. 到期：Schedule 向目标 Session 投递固定 `CHECK_PROMPT` → Agent 调 `check_163_mail` → IMAP SEARCH unseen → 过滤已提醒 UID → 标记并返回 JSON → Agent 按 PRD COPY 叙述。
5. 卸载/fiber dispose → 删除标题前缀匹配的全部任务 → `remindedUids.clear()`。

失败路径：IMAP/认证错误 → `status:error` + 脱敏 message；`ensureTask` 失败 → `ctx.logger.error`，不抛垮进程（对齐 NFR-02）。

#### 2.1.4 单实例适用边界

一个 `DSH_HOME` 上同时只运行一个已启用的本插件进程。`$DSH_HOME/storages/schedule.json` 在该 home 内共用；`cleanupTasks` 删除全部 `dsh-mail-163-reminder:` 前缀任务，`ensureTask` 只保证一个固定标题。`remindedUids` 只在该进程内存中，第二个进程不共享去重集合，重启后会再次报告当前未读。同名 active 任务不原地更新间隔或目标会话。同一 home 上的第二个 Host 不在本 Feature 范围内。

#### 2.1.3 接口设计

| 接口 | 说明 |
| ---- | ---- |
| `check_163_mail` | `defineTool`；无参数；`timeoutMs: 15000`；输出字符串 JSON |
| `ctx.schedule.catalog/create/edit` | 与本仓库 `ScheduleService` 对齐：`catalog()` 返回不分页的任务目录；`create(ScheduleCreateRequest)`；`edit({id,action:'delete'})`。ensure 与 cleanup 都走 `catalog()`，不使用会分页截断的 `list` |
| 安装 CLI | `dsh plugin --profile <name> add ./plugins/dsh-mail-163-reminder`；验证 `dsh --profile <name> --dump-config` 出现 bundle 层 |

### 2.2 配置变更

| 配置项 | 当前用途与来源 | 默认值/缺失行为 | 生效时机 |
| ------ | -------------- | --------------- | -------- |
| `email` | IMAP user | Schema required | 加载时；启用后用于连接 |
| `authCode` | IMAP 授权码 | Schema required；禁止提交真实值 | 同上 |
| `intervalSeconds` | every 间隔秒 | 3600；运行时下限 60 | ensureTask 创建时写入 timing；**已存在同名任务则不更新间隔**（上游行为） |
| `enabled` | 是否注册工具与任务 | false | 加载时 |
| `targetSessionId` | 投递既有会话 | 省略 → `new_once` | ensureTask 创建时 |
| `engines.dsh` / peers | 安装准入 | **改为兼容本 fork 0.3.x**（实施时按 `pnpm dsh --version` / 安装拒绝信息钉定区间） | `dsh plugin add` |

本地凭据示例（勿入库）：在 profile `cordis.patch.yml` 的 insert 行 `config` 中填写；或维护 `cordis.patch.local.yml` 并由个人加载约定引入（若采用，须写入 Feature README 且 gitignore）。

### 2.3 分模块详细设计

#### 2.3.1 Vendor 与安装（FR-01 / AC-01）

1. 将上游检出复制到 `plugins/dsh-mail-163-reminder/`（保留其 `src/`、`cordis.patch.yml`、`locale/`、`package.json`；`lib/` 由构建生成，是否提交 `lib/`：优先提交构建产物以便 `dsh plugin add` 免本地 tsdown，或文档强制 `npm run build`——**推荐提交 `lib/` + 源码**，与上游现状一致）。
2. 根 `.gitignore`：**不要** ignore 整个 `plugins/`；可 ignore `plugins/**/node_modules`、`plugins/**/.env`。
3. 安装：`dsh plugin --profile <personal> add ./plugins/dsh-mail-163-reminder`（路径相对调用 cwd）。
4. 文档：在 `plugins/dsh-mail-163-reminder/README.md` 增加本 fork 安装段与凭据注意；指向 PRD AC。

#### 2.3.2 运行时行为核对（FR-02～04）

对照本仓库 Schedule 类型后，插件使用 `catalog` / `create` / `edit`。`catalog()` 不分页。实施用真实 profile 启动验证：

- 启用且 `targetSessionId` 指向已有会话时，`storages/schedule.json`（或 Host 当前 schedule 存储）中可见固定 title 的 `every` 任务。省略 `targetSessionId` 时目标为 `new_once`；本 fork 的 Web Host 不能创建会话，`ensureTask` 失败且任务不落盘。
- `enabled: false` 冷启动会调用 `cleanupTasks`，删除标题前缀 `dsh-mail-163-reminder:` 的残留任务。卸载时 dispose 路径同样调用 `cleanupTasks`。

#### 2.3.3 安全（FR-03 / AC-03）

- 保持 `redact.ts`：错误串替换 `authCode`/`email`；
- 工具 `render` 仅文本 JSON；禁止把 config 打进 logger；
- Review：确保无 `console.log(config)` 类回归。

### 2.4 供评审的代码设计（for review check）

以下对照当前已落地实现。审查重点：引擎区间、安装路径、`catalog` 清理、不改变 IMAP/去重语义。

**A. `package.json` 引擎（拟议）**

```json
{
  "engines": { "dsh": ">=0.3.0-0 <0.4.0" },
  "peerDependencies": {
    "@deepseek-ai/cordis": "*",
    "@deepseek-ai/dsh-schedule": "*",
    "@deepseek-ai/dsh-tools": "*",
    "@deepseek-ai/schemastery": "*"
  }
}
```

审查问题：区间是否应用本机 `dsh` 实测版本收紧；peer 过宽是否可接受（个人 fork 优先可装）。

**B. 任务确保 / 清理（当前实现，`src/schedule-tasks.ts`）**

```ts
async function ensureTask(schedule: ScheduleServiceLike, cfg: EnsureTaskConfig): Promise<void> {
  const entries = await schedule.catalog()
  const existing = entries.find((t) => t.status === 'active' && t.title === TASK_TITLE)
  if (existing) return // 已存在同名 active 任务时不更新 interval / target
  await schedule.create({
    title: TASK_TITLE,
    prompt: CHECK_PROMPT,
    timing: { kind: 'every', every_seconds: Math.max(60, Math.trunc(cfg.intervalSeconds)) },
    target: cfg.targetSessionId
      ? { kind: 'session', sessionId: cfg.targetSessionId }
      : { kind: 'new_once' },
  })
}
```

`enabled === false` 时 `apply` 仍注册一个 effect，调用 `cleanupTasks`：`catalog()` 后对每个标题前缀为 `dsh-mail-163-reminder:` 的任务 `edit({ action: 'delete' })`。

审查问题：若用户改间隔，是否接受“删任务或改 title 才能重建”；首版接受上游行为并在 README 写明。

**C. 脱敏（现有，必须保留）**

```ts
export function redact(error: unknown, secrets: readonly string[]): string {
  let text = error instanceof Error ? error.message : String(error)
  for (const secret of secrets) {
    if (secret) text = text.split(secret).join('***')
  }
  // …
  return text
}
```

## 3. 风险评估

| 风险与触发条件 | 影响 | 缓解措施 | 验证方式 |
| -------------- | ---- | -------- | -------- |
| `engines.dsh` 仍锁 `<0.3.0` | `plugin add` 拒绝 | 任务 T1 先改区间并实测 | AC-01 |
| 163 IMAP / 授权码错误 | 会话仅见 error | redact + COPY-03；进程不崩 | AC-05 |
| 重启后重复提醒未读 | 用户感知噪音 | PRD 已接受；README 说明 | 人工 |
| `ensureTask` 不更新已有任务间隔 | 改配置不生效 | 文档：删除旧任务或改 title 后重建；可选后续增强 | README + 可选单测 |
| 预设暴露 `check_163_mail` | 无关 Agent 调用 | BR-05：约束个人预设 | 人工检查 preset |
| 同一 `DSH_HOME` 再起一个已启用进程 | 互相删除前缀任务，UID 不去重 | 适用边界限定单进程；文档写明 | 见 §2.1.4 |

## 4. 兼容性考量

| 端与版本/协议组合 | 是否兼容及依据 | breaking change / 旧端行为 | 是否需配套发版与上线顺序 |
| ----------------- | -------------- | -------------------------- | ------------------------ |
| 本 fork DSH 0.3.x + 改引擎后的插件 | 目标兼容 | 相对上游 package.json 为 breaking（仅对本 vendor 副本） | 先改引擎再 add |
| DSH 0.2.x | 非本 Feature 目标 | 可继续用上游原版区间 | 无 |
| 官方默认 web/desktop profile | 不安装本插件 | 无影响 | 无 |
| 同一 `DSH_HOME` 的第二个已启用进程 | 不适用 | 调度文件共用，UID 内存不共享 | 无 |

无 Session 格式 / SCHEMA_VERSION 变更。

## 5. 任务分解

| 任务 | 关联模块/决策 | 变更文件（新增/修改/删除） | 前置依赖 | 交付物与验收条件 |
| ---- | ------------- | -------------------------- | -------- | ---------------- |
| T1 Vendor 源码 | FR-01 | 新增 `plugins/dsh-mail-163-reminder/**`（自上游）；gitignore `node_modules`/本地密钥 | 无 | 目录可 `npm install --legacy-peer-deps && npm run build` |
| T2 引擎/peer 适配 | 决策引擎 | 修改该包 `package.json` | T1 | 对本机 DSH `plugin add` 不再因 engines 拒绝 |
| T3 安装与配置文档 | FR-01/03 | 修改插件 README；可选根文档短链 | T2 | 按文档可装进个人 profile；样例无真实凭据 |
| T4 行为验收 | FR-02/04, AC-02/04/05 | [test/TEST_PLAN.md](../test/TEST_PLAN.md)、[review/smoke_notes.md](../review/smoke_notes.md) | T3 | 周期任务落盘、会话查收结果、残留任务冷启动清理、错误恢复均有当次证据 |
| T5（可选）禁用态 Schema | Schema 决策 | `src/index.ts` Config Schema | T1 | `enabled:false` 可不填真实邮箱仍能加载 |

### 业务测试

业务用例与结果矩阵在 [test/TEST_PLAN.md](../test/TEST_PLAN.md)。AC-02/04 保留既有 `targetSessionId` 的 Host 证据。IMAP 的新邮件、无新邮件、UID 去重、认证或断网及恢复由 `tests/imap-fake.test.mjs` 的隔离替身覆盖，不把缺真实邮箱当作唯一阻碍，也不把授权码写入仓库。`tests/apply-chain.test.mjs` 覆盖启用建任务、工具结果、dispose 清理和禁用冷启动删残留。`tests/smoke-apply.test.mjs` 仍只调用 `ensureTask` / `cleanupTasks`，不能单独充当这些 AC。真邮箱不进入默认 CI。
