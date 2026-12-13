# 997: 接入 163 邮箱提醒插件

| 项 | 值 |
|---|---|
| Phase | draft |
| Profile | standard |
| 优先级 | P1 |
| 负责人 | 待填 |
| 目标日期 | 待填 |
| 涉及子系统 | schedule,tools,plugins |

## 一句话描述

将 justin201911/dsh-mail-163-reminder 纳入工程，支持按配置定时查收 163 邮件并在会话中提示

## 背景

已有独立 DSH 插件仓库可定时 IMAP 查收 163 邮箱并向会话报告；需要在本 fork 工程中作为正式 Feature 跟踪集成、配置与验收。

## 关键决策

- 有效需求与 AC 维护源：[spec/PRD.md](spec/PRD.md)（Profile：standard）。
- 集成：vendoring 至 `plugins/dsh-mail-163-reminder/`，经 `dsh plugin --profile <name> add` 安装；禁止仅 `--patch` 加载。
- 默认不进官方 shipped profile；`enabled` 默认 false；凭据仅本地配置、不入库。
- 无新增专用 UI；会话消息复用既有气泡，文案见 PRD COPY-01～03。
- 技术方案：[design/TECH_DESIGN.md](design/TECH_DESIGN.md)（须先适配 `engines.dsh` 至 0.3.x；上游原为 `<0.3.0`）。

## 上下文索引

- [素材索引](context/_INDEX.md)
- [产品规格 PRD](spec/PRD.md)（有效需求 / AC）
- [技术方案](design/TECH_DESIGN.md) · [HTML 审阅版](design/TECH_DESIGN.html)
- [设计评审](review/design_review.md)（有条件通过）
- [实施记录](review/implement_notes.md)（代码已落地；profile 安装与真邮箱冒烟待本机）
- [代码评审](review/code_review.md)（建议合并 / 代码就绪）
- [冒烟记录](review/smoke_notes.md)（plugin add + dump-config + Host 启动已过；真 IMAP / 落盘任务清理仍缺）
