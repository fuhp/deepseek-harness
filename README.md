# DeepSeek Harness

English | [中文](README.zh.md)

DeepSeek Harness (`dsh`) is an open-source agent harness developed by [DeepSeek AI](https://deepseek.com).

It is built on an **everything-is-a-plugin** architecture and powered by [Cordis](https://github.com/cordiverse/cordis), whose design is described in [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512).

Documentation: [https://deepseek-harness.github.io/deepseek-harness/](https://deepseek-harness.github.io/deepseek-harness/)

## This fork

This checkout is [fuhp/deepseek-harness](https://github.com/fuhp/deepseek-harness) on branch `master`. Feature specifications are under [mai-specs/](mai-specs/README.md). The feature index is [mai-specs/ROADMAP.md](mai-specs/ROADMAP.md).

### 163 mail reminder (Feature 997)

`dsh-mail-163-reminder` checks one 163 mailbox on a recurring schedule over IMAP (`imap.163.com:993`) and reports new mail in one existing session. Code is in [plugins/dsh-mail-163-reminder/](plugins/dsh-mail-163-reminder/). Configuration and limits stay in [plugins/dsh-mail-163-reminder/README.md](plugins/dsh-mail-163-reminder/README.md).

Supported versions: branch `master`; Node.js `^24.22.3 || >=26.13.1` (root `engines`); DSH `>=0.3.0-0 <0.4.0` (plugin `engines.dsh`). This tree is DSH `0.3.0-rc.1`. Launch with `pnpm dsh` from this checkout. One enabled process per `DSH_HOME`: schedule storage is shared, and UID dedupe lives in that process only.

From a clean clone, install, build, test, enable, start, and verify:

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

Write the mailbox only in `$DSH_HOME/profiles/<profile>/cordis.patch.yml`. `targetSessionId` must be an existing session. `enabled: true` turns the check on. Do not commit that file.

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

`npm test` covers the fake mailbox and the apply chain without a real authorization code. Feature 997 process documents:

| Stage | Path |
| --- | --- |
| Brief and context | [mai-specs/997-mail-163-reminder/BRIEF.md](mai-specs/997-mail-163-reminder/BRIEF.md) |
| Product spec | [mai-specs/997-mail-163-reminder/spec/PRD.md](mai-specs/997-mail-163-reminder/spec/PRD.md) |
| Technical design | [mai-specs/997-mail-163-reminder/design/TECH_DESIGN.md](mai-specs/997-mail-163-reminder/design/TECH_DESIGN.md) |
| Business test plan | [mai-specs/997-mail-163-reminder/test/TEST_PLAN.md](mai-specs/997-mail-163-reminder/test/TEST_PLAN.md) |
| Reviews and smoke | [mai-specs/997-mail-163-reminder/review/smoke_notes.md](mai-specs/997-mail-163-reminder/review/smoke_notes.md) |

## Developer preview

DeepSeek Harness is in _developer preview_ and iterating rapidly. **THERE WILL BE COMPATIBILITY-BREAKING CHANGES.**

Review the [safety notice](SAFETY.md) before running the project.

## Run

### Run from `npm`

Install `Node.js`, then run:

```sh
npx @deepseek-ai/dsh web
```

The command starts the Web UI at `http://127.0.0.1:3080` by default and opens it in the default browser for a local launch. An SSH launch only prints the host URL because the SSH client or editor owns the local forwarded address. Pass `--no-open` to run the server without opening a browser. See [Web UI guide](docs/user/guide/index.md).

### Run from source

To run from a repository checkout:

```sh
git clone https://github.com/deepseek-ai/deepseek-harness.git
cd deepseek-harness
pnpm install
pnpm run build
pnpm dsh web
```

`pnpm run build` prepares the repository artifacts. `pnpm dsh web` uses those built artifacts without rebuilding.

## Community and support

- Submit feedback or bug reports through [GitHub Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions).
- Add the [`dsh-plugin`](https://github.com/topics/dsh-plugin) topic to your plugin repository for discoverability.
- Join <a href="https://discord.gg/4MrtZUhpxg">DeepSeek Harness Discord community</a>.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Development

Start with the [development guide](docs/development.md) and [architecture documentation](docs/architecture.md).

`pnpm run dev:web` builds, serves, and rebuilds client bundles on source edits in one terminal, and `make help` lists the matching Make targets for Web and Desktop; the guide's application commands section owns the full table.

For agents, follow [AGENTS.md](AGENTS.md).

## Citation

```bibtex
@misc{deepseek-harness2026,
  title={DeepSeek Harness: Everything is a Plugin},
  author={DeepSeek-AI},
  year={2026},
  publisher={GitHub},
  howpublished={\url{https://github.com/deepseek-ai/deepseek-harness}},
}
```

## License

[MIT](LICENSE)

Third-party dependencies and their licenses are disclosed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
