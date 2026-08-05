# Internal material boundaries (non-public)

Research, competitive analysis, business assets, and internal evals unrelated to the open Themis product have been moved out of this repository tree — **not deleted**.

[简体中文](./zh-CN/INTERNAL.md)

**Archive location:** Private archive outside this public tree (local research only, not distributed with the public remote).  
Maintainer local path example: `../archive/v1.1-research/` (relative to parent workspace — not remote repo content).

| Archive subdirectory | Contents |
|----------------------|----------|
| `github/` | Third-party / reference repo local clones |
| `workspace/` | Frontend-backend integration drafts |
| `benchmark/`, `benchmark-26.07-*` | Internal industrial evals, Lark snapshots, ops originals |
| `business-assets/` | Real business lines `G004` / `G010` templates and config |
| `internal-evals/` | Business eval seeds and datasets |
| `internal-acceptance/` | Internal acceptance / ops feedback docs (AC originals) |
| `docs-metis-legacy/`, `docs-empty-shells/` | Conflicting product docs and empty shells |
| `parent-links/` | Irrelevant parent-dir soft links (e.g. `ai`) |

Public tree retains: framework code, sanitized demo `examples/G-demo`, and mechanism eval sets based on `G-demo` / `G-alt`.

## First push to public remote

Must use a **clean tree** (orphan branch or new repo import of current workspace). **Do not** push old Git history still containing Lark snapshots, business eval sets, or `.workspace` integration drafts. Before push confirm `git ls-files benchmark .workspace` is empty.

This `open-themis` snapshot has **no `.git`** — initialize fresh when publishing.

## No production secrets

- Never commit `config.local.yaml`, API keys, or real `assets/` business data
- Use environment variables or local gitignored files for development
- Do not paste archive chat originals, customer PII, or unsanitized wiki in issues / PRs / public docs
