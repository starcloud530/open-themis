# Themis documentation index

For open-source contributors and self-hosting users. All links below resolve inside this repository.

[简体中文](./zh-CN/README.md)

## Getting started

| Doc | Topic |
|-----|-------|
| [getting-started.md](./getting-started.md) | 5-minute path: install → Themis Helpdesk → CLI / playground |
| [guides/local-stack.md](./guides/local-stack.md) | Try-it tech stack + capability trade-offs vs production |
| [guides/config.md](./guides/config.md) | Global and per-group configuration |
| [guides/group-policy-ui.md](./guides/group-policy-ui.md) | Ops: edit pipeline policy in Settings (no secrets) |
| [guides/self-hosting.md](./guides/self-hosting.md) | Docker Compose deployment |
| [../examples/G-themis/README.md](../examples/G-themis/README.md) | Dogfooding helpdesk (docs → KB) |
| [../examples/G-demo/README.md](../examples/G-demo/README.md) | Mechanism / eval demo line |
| [../deploy/README.md](../deploy/README.md) | `deploy/` directory notes |

Docs are Markdown in-repo (readable on GitHub). **Live site:** [starcloud530.github.io/open-themis](https://starcloud530.github.io/open-themis/) (VitePress + GitHub Pages; rebuilds on merge to `main`). Local preview: `pnpm docs:dev`.

## Core concepts

| Doc | Topic |
|-----|-------|
| [concepts/architecture.md](./concepts/architecture.md) | Outer flow + inner agent + hard gate |
| [concepts/input-type.md](./concepts/input-type.md) | `input_type` 0/1/2 and human collaboration |
| [concepts/evidence-and-gate.md](./concepts/evidence-and-gate.md) | Evidence collection and hard gate |
| [concepts/multi-kb-isolation.md](./concepts/multi-kb-isolation.md) | Multi-KB / business-line isolation |
| [concepts/eval-gate.md](./concepts/eval-gate.md) | P0 eval gate (public sanitized sets) |

## Guides

| Doc | Topic |
|-----|-------|
| [guides/local-stack.md](./guides/local-stack.md) | Local install stack (mock / memory / embedded vectors) |
| [guides/group-policy-ui.md](./guides/group-policy-ui.md) | Ops: edit pipeline policy in Settings |
| [guides/evals.md](./guides/evals.md) | Run P0 gate and read reports |
| [guides/writing-evals.md](./guides/writing-evals.md) | Write eval cases |
| [../evals/README.md](../evals/README.md) | `evals/` layout and runner details |

## API

| Doc | Topic |
|-----|-------|
| [api/reply.md](./api/reply.md) | `POST /api/v1/reply` and v0.0 compatibility |

## Other

| Doc | Topic |
|-----|-------|
| [changelog-notes.md](./changelog-notes.md) | Directory name v1.1 vs package 0.1.0 |
| [INTERNAL.md](./INTERNAL.md) | Internal / third-party material moved out (non-public) |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | Contributing and CI three gates |
| [../README.md](../README.md) | Project home |

## Conventions

- User-visible behavior changes must update docs
- Real business-line assets and internal evals stay out of the public tree; demos use `examples/G-demo`
- Doc site: VitePress on the same `docs/` tree — edit Markdown here; site rebuilds on merge to `main`

Chinese documentation: [zh-CN/](./zh-CN/)
