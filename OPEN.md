# open-themis

Public / internationalization working tree copied from `themis/` (source-only snapshot: no `.git`, no `node_modules`, no `config.local.yaml` in this copy).

| Item | Detail |
|------|--------|
| **Product** | Themis v1.1 technical preview |
| **Purpose of this tree** | English-first GitHub surface for the global open-source community |
| **Default language** | English README and `docs/`; Chinese preserved under `README.zh-CN.md` and `docs/zh-CN/` |
| **Private / CN ops** | Remains at `../themis` (and archive outside this folder) — do not edit those paths from here |

## What changed in this tree

- Root [README.md](./README.md) is English; [README.zh-CN.md](./README.zh-CN.md) keeps the Chinese home page.
- Community files ([CONTRIBUTING.md](./CONTRIBUTING.md), [SECURITY.md](./SECURITY.md), [AGENTS.md](./AGENTS.md), [CHANGELOG.md](./CHANGELOG.md)) are English-first with Chinese copies where noted.
- User docs default to English; Chinese originals live under [docs/zh-CN/](./docs/zh-CN/).

## Quick start (same CLI as internal tree)

```bash
pnpm install
pnpm cli --group G-demo --message "how do i cancel my subscription?" --mock
```

## Publishing

This snapshot has no `.git` history. For the first public push, use a **clean tree** (orphan branch or new repository import). Do not push history that still contains Lark snapshots, real business eval sets, or `.workspace` integration drafts. See [docs/INTERNAL.md](./docs/INTERNAL.md).

**No production secrets** in this tree — use `config.local.yaml` (gitignored) or environment variables locally.
