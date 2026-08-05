# Contributing to Themis

Thanks for your interest! This document covers local setup, project conventions, and checks every PR must pass.

[简体中文](./CONTRIBUTING.zh-CN.md)

## Environment

```bash
# Node >= 22, pnpm >= 10
pnpm install
pnpm typecheck && pnpm test
```

Runs offline by default (mock LLM / embedding). For real models, copy `config.example.yaml` to `config.local.yaml` (gitignored) and fill in an OpenAI-compatible endpoint.

## Project layout

- `packages/*` — Libraries under `@themis/*`, TypeScript ESM, `exports` point to `src/` (no build step in dev).
- `apps/*` — Runnable programs (server / cli / web / widget / runtime).
- `evals/` — Eval framework and P0 suites; treated with the same rigor as production code.
- Contracts first: types and Zod schemas live in `packages/contracts`; change contracts before implementations.

## Non-negotiable rules

1. **Do not weaken P0 suite pass criteria.** If thresholds or assertions must change, explain why in the PR and get review.
2. **Evidence discipline.** The agent may rewrite approved templates, but `submit_reply` evidence must come from real tool results; do not bypass the collector.
3. **Group isolation.** Any change that could leak content across `group_id` must have coverage in `cross_kb_isolation`.
4. **Token accounting** uses provider-reported usage only — no local estimates mixed in.
5. **No secrets or real business assets in the repo.** Secrets in `config.local.yaml` / env vars; real assets in gitignored `assets/`; demo material in `examples/`.

## Documentation

User-facing docs live in [`docs/`](./docs/) (English) and [`docs/zh-CN/`](./docs/zh-CN/) (简体中文). Edit those Markdown files directly — no separate content tree. After merge to `main`, the [GitHub Pages site](https://starcloud530.github.io/open-themis/) rebuilds automatically.

Local preview:

```bash
pnpm docs:dev          # hot reload
pnpm docs:build        # static output → docs/.vitepress/dist
pnpm docs:preview      # serve the built site
```

## PR checklist

CI (`.github/workflows/ci.yml`) runs these **three gates**; run locally before push:

```bash
pnpm typecheck
pnpm test
pnpm eval:p0 --deps mock --allow-known-failures
```

- Keep PRs focused — one logical change per PR.
- New behavior needs tests (vitest for units; eval cases when reply quality / safety is affected).
- Public APIs in `packages/contracts` need doc comments.

## Commit style

Short imperative subject; body explains **why**. Reference related issues when applicable.

## Code of conduct

Participation implies agreement with [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).
