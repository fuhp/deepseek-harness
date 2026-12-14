# 设计评审：997 接入 163 邮箱提醒插件

> 状态：有条件通过 | 评审日期：2026-12-13 | 评审对象：[design/TECH_DESIGN.md](../design/TECH_DESIGN.md) | 需求源：[spec/PRD.md](../spec/PRD.md) | 代码基线：`master` @ `a9ef6210`（方案自述）+ 上游 zip 抽样（设计阶段）
> [返回需求简报](../BRIEF.md)

## 总体结论

**有条件通过。**

方案问题定义准确：在个人 fork 内 vendor 既有 DSH bundle，经 `dsh plugin add` 安装，复用 Host `ctx.schedule` / `ctx.tools` 与上游 IMAP 实现，满足 PRD 的安装、查收、凭据与停用闭环，且明确不做官方包、专用 UI 与跨重启 UID 持久化。MVP 边界清楚，未见为假想扩展预建抽象层或密钥中心。

未发现必须推翻架构的 **P0**。实施前须落实下列 **P1 条件**；满足后方可宣称按方案进入实现验收。本评审不修改 Phase / ROADMAP / PRD / 技术方案正文。

## 需求 → 设计 → 验证对照（摘要）

| PRD | 设计覆盖 | 验证 |
|---|---|---|
| FR-01 / AC-01 可安装 | T1 vendor + T2 引擎 + T3 文档；禁 `--patch` | 人工 `plugin add` / dump-config |
| FR-02 / AC-02 查收 | 复用工具 + ensureTask；间隔下限与 Host 对齐 | 人工（真邮箱）；设计已标 CI 缺口 |
| FR-03 / AC-03 凭据 | redact + 本地 profile 配置 | 人工 diff/日志 |
| FR-04 / AC-04 停用 | unload cleanup；enabled 冷启动缺口见 P1-1 | 人工 + 条件补强 |
| BR-05 工具可见域 | 仅原则提及 | 见 P1-2 |
| NFR-01 间隔 ≥60 | 插件 `Math.max(60,…)`；Host `MIN_EVERY_INTERVAL_SECONDS = 60`（`packages/schedule/schedule/src/domain.ts`） | 创建任务时 Host 会拒绝过小 `every_seconds` |

## 关键发现

### P1-1：AC-04 与「enabled:false 冷启动」清理语义

- **证据**：技术方案 §2.3.2；上游 `apply` 在 `!config.enabled` 时直接 `return`（设计阶段源码抽样 `src/index.ts`），仅在 `ctx.effect` dispose 路径调用 `cleanupTasks`。
- **触发**：进程曾在 `enabled:true` 下创建调度任务后异常退出；再次以 `enabled:false` **冷启动**（无旧 fiber dispose）时，不会执行 cleanup，前缀任务可能残留。
- **影响**：与 AC-04「设置 enabled: false 并重载」在「正常重载/卸载」路径一致，但「冷启动禁用」路径可能失败；验收若不区分易误判。
- **动作（条件）**：二选一写入实施/README，并在 T4 验收步骤写清：
  **(A)** 在 `enabled:false` 的 `apply` 开头仍调用一次 `cleanupTasks`（最小补丁）；或
  **(B)** 明确接受「仅重载/卸载保证清理」，AC-04 验证必须走 dispose 路径，并文档说明崩溃后残留任务需手动删或再启用一次再卸载。

### P1-2：BR-05 缺少可执行落地步骤

- **证据**：PRD BR-05；技术方案风险表仅写「约束个人预设」，任务表无对应项。
- **触发**：bundle 挂到含多 Agent 的宽预设时，`check_163_mail` 对预设内 Agent 可见（上游 README 亦提示）。
- **影响**：个人误用或无关 Agent 触发 IMAP；非安全 P0，但属已确认业务规则。
- **动作（条件）**：T3 README 增加检查清单——推荐挂载的 profile/preset、勿挂到全局宽预设；T4 冒烟确认工具仅出现在预期 Agent 工具列表。

### P1-3：T2 引擎区间为安装硬门槛（已在任务中，升格为通过条件）

- **证据**：上游 `package.json` `engines.dsh`: `>=0.2.0 <0.3.0`；本仓库 `packages/schedule/schedule` 版本 `0.3.0-rc.1`；方案 §1.3 / T2。
- **触发**：未改引擎即 `dsh plugin add`。
- **影响**：AC-01 无法成立。
- **动作（条件）**：完成 T2 并用本机 `dsh`/`plugin add` 实测区间后再宣称可安装；peer 建议钉在与 fork 一致的 0.3 主线，避免方案示意中的 `"*"` 掩盖 API 断裂（可将 `"*"` 改为实施时实测收紧，见 P2-1）。

### P2-1：拟议 `peerDependencies: "*"` 过宽

- **证据**：技术方案 §2.4 A。
- **动作**：实施时按安装/运行结果收紧到与本 fork 一致的版本范围；个人 fork 可先宽后窄，但不要把 `"*"` 当作最终契约写进对外 README。

### P2-2：禁用态 Schema 仍 required（T5）

- **证据**：PRD 枚举写「启用时必填」；上游 Schema 始终 `required`；方案已记录文档占位策略。
- **动作**：首版文档占位可接受；若体验差再做 T5。不阻塞通过。

### P2-3：ensureTask 不更新已有任务间隔

- **证据**：方案 §2.2 / §2.4 B；与上游行为一致并已接受。
- **动作**：README 写明「改间隔需删任务或改 title 后重建」。保持现状。

## 减法推演

| 删减项 | 仍满足 AC？ | 结论 |
|---|---|---|
| 不进 `packages/`、不做官方默认启用 | 是 | 保持 |
| 不做 UID 持久化 | 是（BR-03 已接受） | 保持 |
| 不做 env 注入凭据 | 是 | 保持 |
| 不做 T5 Schema 放宽 | 是（占位） | 可延后 |
| 不做引擎修改 | **否**（AC-01） | 必须保留 T2 |

未发现应删除的额外抽象；vendor + 适配是当前最小路径。

## 供评审代码设计

§2.4 覆盖引擎补丁、`ensureTask` 不变量与 `redact` 要求，足以判断集成质量。片段标明「拟议/现有」，未伪称已实现。缺口：未展示 `enabled:false` 冷启动清理的拟议分支（与 P1-1 相关）；落实条件 A 时应补一小段示意或直接在实现中体现。2026-12-14 该分支已在 `attachReminder` 落地，技术方案 §2.1.2 与 §2.1.4 是当前行为。

## 业务测试缺口（回传编排者）

- AC-02/05 依赖 163 网络与授权码，不适合作默认 CI 门禁（方案已说明）。
- 2026-12-14：业务用例已写入 [test/TEST_PLAN.md](../test/TEST_PLAN.md)。P1-1(A) 已在 `src/index.ts` 落地，并在有残留前缀任务时完成 `enabled: false` 冷启动清理。当次 Host / IMAP 结果见 [smoke_notes.md](./smoke_notes.md)。`tests/smoke-apply.test.mjs` 只覆盖 `ensureTask` / `cleanupTasks` 替身。
- 2026-12-14 补交：技术方案 §2.1.4 写明单实例边界（一个 `DSH_HOME` 一个已启用进程；调度文件共用；UID 仅进程内）。`attachReminder` 与 `checkMail` 的 `open` 替身已补 apply 链路和隔离 IMAP 测试，结果矩阵在测试计划。上文 P1 表保留评审当时的证据，不把补交前的缺口改写成当时已关闭。
- 本 Skill 不派发 `my-create-test-plan`。

## 必须补齐 / 可延后 / 保持

| 类别 | 项 |
|---|---|
| 必须（通过条件） | P1-1 选定 A 或 B 并写入验收步骤；P1-2 README/T4 预设约束；P1-3 完成 T2 实测 |
| 可延后 | T5 Schema；ensureTask 自动更新间隔；peer 精细钉版本（在可装前提下） |
| 保持 | vendor 路径、禁 `--patch`、进程内 UID、不做官方默认启用、人工冒烟为主 |

## 未覆盖范围

- 未在本机再次检出上游 zip 做逐文件 diff（设计阶段已抽样；实施 T1 时复核）。
- 未实际执行 `dsh plugin add`（计划中的运行证据，非本评审缺陷）。
- 未审查 Cordis HMR 在「仅改 config」时是否总是 dispose 旧 fiber（P1-1 用验收路径约束规避）。
- 同一 `DSH_HOME` 的第二个已启用进程不在适用范围内（§2.1.4）。
