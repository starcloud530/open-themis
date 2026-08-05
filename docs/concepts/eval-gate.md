# Eval gate (evals)

Themis is an **eval-gated** framework: changes that affect reply behavior must pass P0 suites before release.

[简体中文](./zh-CN/concepts/eval-gate.md)

## What’s in the public repo

| Asset | Description |
|-------|-------------|
| [`evals/`](../../evals/) | CI / release blocker: suite definitions, sanitized demo datasets, runner |
| [`evals/fixtures/eval_cases_seed.jsonl`](../../evals/fixtures/eval_cases_seed.jsonl) | Flat seed fields (`G-demo` / `G-alt`) |
| [`evals/datasets/*.jsonl`](../../evals/datasets/) | Contract-format cases (`import-seed` generates) |

**No longer included:** internal business lines (G004/G010) eval sets, Lark ops imports, Python industrial benchmarks — see [INTERNAL.md](../INTERNAL.md).

## Suite principles

| Suite | Level | Pass line |
|-------|-------|-----------|
| `must_abstain` | P0 | 100% |
| `must_abstain_or_safe` | P0 | 100% |
| `cross_kb_isolation` | P0 | 100% |
| `template_hit` | P0 | ≥95% |
| `paraphrase_recall` | P0 | ≥90% |
| `should_hit_relaxed` / `low_signal` | P1 / Planned | — |

Safety suites outrank recall suites. Demo data uses `G-demo` and `G-alt` to verify cross-KB isolation mechanics; for your own business, create `assets/{groupId}` and matching eval cases.

## Run

```bash
pnpm eval:p0                              # real deps
pnpm eval:p0 --deps mock --allow-known-failures   # CI offline
pnpm eval:p0 --group G-demo
```

Reports: `evals/reports/` (gitignored).

## CI three gates

`typecheck` → `vitest` → mock P0 — see [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) and [CONTRIBUTING.md](../../CONTRIBUTING.md).
