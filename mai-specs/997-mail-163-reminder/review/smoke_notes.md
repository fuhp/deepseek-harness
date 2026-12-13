# 冒烟记录：997 mail-163-reminder

> 日期：2026-12-13 | 环境：本机 fork；`DSH_HOME=.tools/dsh-home`；Node `v26.0.0`（engines 警告：要 `^24.22.3 || >=26.13.1`）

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
