# DeepSeek Harness

[English](README.md) | 中文

DeepSeek Harness（`dsh`）是由 [DeepSeek AI](https://deepseek.com) 开发的开源 agent harness（智能体框架）。

它构建于**一切皆插件**的架构之上，由 [Cordis](https://github.com/cordiverse/cordis) 驱动，其设计参见论文 [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512)。

文档：[https://deepseek-harness.github.io/deepseek-harness/](https://deepseek-harness.github.io/deepseek-harness/)

## 本 fork

本检出是 [fuhp/deepseek-harness](https://github.com/fuhp/deepseek-harness) 的 `master` 分支。Feature 规格在 [mai-specs/](mai-specs/README.md)。需求编号索引是 [mai-specs/ROADMAP.md](mai-specs/ROADMAP.md)。

### 163 邮件提醒（Feature 997）

`dsh-mail-163-reminder` 按周期通过 IMAP（`imap.163.com:993`）查收一个 163 邮箱，并在一个已有会话中报告新邮件。代码在 [plugins/dsh-mail-163-reminder/](plugins/dsh-mail-163-reminder/)。配置与限制以 [plugins/dsh-mail-163-reminder/README.md](plugins/dsh-mail-163-reminder/README.md) 为准。

支持的版本：分支 `master`；Node.js `^24.22.3 || >=26.13.1`（根 `engines`）；DSH `>=0.3.0-0 <0.4.0`（插件 `engines.dsh`）。本树是 DSH `0.3.0-rc.1`。用本检出的 `pnpm dsh` 启动。每个 `DSH_HOME` 只运行一个已启用进程：调度存储是共用的，UID 去重只在该进程内。

从干净克隆安装、构建、测试、启用、启动并验证：

```sh
git clone https://github.com/fuhp/deepseek-harness.git
cd deepseek-harness
git checkout master
pnpm install
pnpm run build:artifacts
cd plugins/dsh-mail-163-reminder
npm ci --ignore-scripts --legacy-peer-deps --registry https://registry.npmjs.org
npm test
npm run build
cd ../..
DSH_HOME="$HOME/.dsh" pnpm dsh plugin --profile <profile> add "$PWD/plugins/dsh-mail-163-reminder"
```

邮箱只写在 `$DSH_HOME/profiles/<profile>/cordis.patch.yml`。`targetSessionId` 必须是已有会话。`enabled: true` 才开始查收。不要提交该文件。

```yaml
- insert:
    - id: mail-163-reminder
      name: dsh-mail-163-reminder
      config:
        email: "you@163.com"
        authCode: "your-163-authorization-code"
        intervalSeconds: 3600
        enabled: true
        targetSessionId: "<existing-session-id>"
```

```sh
DSH_HOME="$HOME/.dsh" pnpm dsh --profile <profile> --no-open
python3 -c 'import pathlib; text=pathlib.Path.home().joinpath(".dsh/storages/schedule.json").read_text(); assert "dsh-mail-163-reminder:" in text; print("schedule task stored")'
```

`npm test` 用假邮箱和 apply 链路覆盖，不需要真实授权码。Feature 997 的过程文档：

| 阶段 | 路径 |
| --- | --- |
| 简报与上下文 | [mai-specs/997-mail-163-reminder/BRIEF.md](mai-specs/997-mail-163-reminder/BRIEF.md) |
| 产品规格 | [mai-specs/997-mail-163-reminder/spec/PRD.md](mai-specs/997-mail-163-reminder/spec/PRD.md) |
| 技术方案 | [mai-specs/997-mail-163-reminder/design/TECH_DESIGN.md](mai-specs/997-mail-163-reminder/design/TECH_DESIGN.md) |
| 业务测试计划 | [mai-specs/997-mail-163-reminder/test/TEST_PLAN.md](mai-specs/997-mail-163-reminder/test/TEST_PLAN.md) |
| 评审与冒烟 | [mai-specs/997-mail-163-reminder/review/smoke_notes.md](mai-specs/997-mail-163-reminder/review/smoke_notes.md) |

## 开发者预览

DeepSeek Harness 处于 _开发者预览_ 阶段，正在快速迭代。**未来将出现破坏兼容性的变更。**

运行本项目前，请阅读[安全说明](SAFETY.zh.md)。

<a id="run"></a>

## 运行

### 通过 `npm` 运行

安装 `Node.js`，然后运行：

```sh
npx @deepseek-ai/dsh web
```

该命令默认会在 `http://127.0.0.1:3080` 启动 Web UI，本机启动时还会用默认浏览器打开页面。通过 SSH 启动时只打印宿主机 URL，因为本地转发地址由 SSH 客户端或编辑器持有。传入 `--no-open` 可仅运行服务器而不打开浏览器。详见 [Web UI 指南](docs/user/guide/index.zh.md)。

<a id="run-from-source"></a>

### 从源码运行

如需从仓库源码运行：

```sh
git clone https://github.com/deepseek-ai/deepseek-harness.git
cd deepseek-harness
pnpm install
pnpm run build
pnpm dsh web
```

`pnpm run build` 会准备仓库产物。`pnpm dsh web` 会直接使用这些已构建产物，不会重新构建。

## 社区与支持

- 通过 [GitHub Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions) 提交反馈或 bug 报告。
- 为你的插件仓库添加 [`dsh-plugin`](https://github.com/topics/dsh-plugin) 话题，便于被发现。
- 欢迎加入 DeepSeek Harness 企微群！扫描下方二维码填写入群问卷，小助手会定期发送入群邀请。

<table>
  <thead>
    <tr>
      <th align="center">入群问卷</th>
      <th align="center">微信公众号</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center"><a href="https://trtgsjkv6r.feishu.cn/share/base/form/shrcnIt5twSVdLGD52KJBckGCgg"><img src="https://cdn.deepseek.com/harness/readme/community-wecom-survey.png" alt="DeepSeek Harness 入群问卷二维码" width="180" height="180"></a></td>
      <td align="center"><img src="https://cdn.deepseek.com/harness/readme/community-wechat-official-account.png" alt="DeepSeek Harness 团队微信公众号二维码" width="180" height="180"></td>
    </tr>
  </tbody>
</table>

## 参与贡献

参见 [CONTRIBUTING.md](CONTRIBUTING.zh.md)。

## 开发

请先阅读[开发指南](docs/development.zh.md)与[架构文档](docs/architecture.zh.md)。

`pnpm run dev:web` 会在一个终端里完成构建、启动，并在源码修改时重建 client bundle；`make help` 列出 Web 与 Desktop 对应的 Make target。完整表格见开发指南的「应用命令」一节。

面向 agent：请遵循 [AGENTS.md](AGENTS.md)。

## 引用

```bibtex
@misc{deepseek-harness2026,
  title={DeepSeek Harness: Everything is a Plugin},
  author={DeepSeek-AI},
  year={2026},
  publisher={GitHub},
  howpublished={\url{https://github.com/deepseek-ai/deepseek-harness}},
}
```

## 许可证

[MIT](LICENSE)

第三方依赖及其许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
